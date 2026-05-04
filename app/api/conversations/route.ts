import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface GroupInfo {
  id: string;
  name: string;
  avatar_url: string | null;
  group_type: string;
}

interface LastMsg {
  content: string;
  created_at: string;
  sender_type: string;
  message_type: string;
  metadata: Record<string, unknown> | null;
}

export async function GET(_request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { data: groupMembers, error: gmError } = await supabase
      .from("group_members")
      .select("group_id")
      .eq("user_id", user.id);

    if (gmError) throw gmError;

    if (!groupMembers || groupMembers.length === 0) {
      return NextResponse.json({ conversations: [] });
    }

    const groupIds = (groupMembers as { group_id: string }[]).map(gm => gm.group_id);

    const { data: groups, error: gError } = await supabase
      .from("groups")
      .select("id, name, avatar_url, group_type")
      .in("id", groupIds);

    if (gError) throw gError;

    const { data: lastMessages } = await supabase
      .from("messages")
      .select("group_id, content, created_at, sender_type, message_type, metadata")
      .in("group_id", groupIds)
      .order("created_at", { ascending: false });

    const lastMsgMap = new Map<string, LastMsg>();
    if (lastMessages) {
      for (const msg of lastMessages as (LastMsg & { group_id: string })[]) {
        if (!lastMsgMap.has(msg.group_id)) {
          lastMsgMap.set(msg.group_id, {
            content: msg.content,
            created_at: msg.created_at,
            sender_type: msg.sender_type,
            message_type: msg.message_type,
            metadata: msg.metadata as Record<string, unknown> | null,
          });
        }
      }
    }

    const { data: unreadData } = await supabase
      .from("message_reads")
      .select("group_id, last_read_at")
      .eq("user_id", user.id);

    const unreadMap = new Map<string, string>();
    if (unreadData) {
      for (const ur of unreadData as { group_id: string; last_read_at: string }[]) {
        unreadMap.set(ur.group_id, ur.last_read_at);
      }
    }

    const typedGroups = (groups ?? []) as GroupInfo[];
    const dmGroupIds = typedGroups.filter(g => g.group_type === "dm").map(g => g.id);
    const dmUserMap = new Map<string, { id: string; display_name: string; avatar_url: string | null }>();

    if (dmGroupIds.length > 0) {
      const { data: dmChats } = await supabase
        .from("direct_chats")
        .select("group_id, user1_id, user2_id")
        .in("group_id", dmGroupIds);

      if (dmChats) {
        const typedDmChats = dmChats as { group_id: string; user1_id: string; user2_id: string }[];
        const otherUserIds = typedDmChats.map(dc => dc.user1_id === user.id ? dc.user2_id : dc.user1_id);
        const { data: otherUsers } = await supabase
          .from("users")
          .select("id, display_name, avatar_url")
          .in("id", otherUserIds);

        if (otherUsers) {
          const typedOtherUsers = otherUsers as { id: string; display_name: string; avatar_url: string | null }[];
          for (const dc of typedDmChats) {
            const otherId = dc.user1_id === user.id ? dc.user2_id : dc.user1_id;
            const otherUser = typedOtherUsers.find(u => u.id === otherId);
            if (otherUser) {
              dmUserMap.set(dc.group_id, otherUser);
            }
          }
        }
      }
    }

    const conversations = typedGroups.map(g => {
      const lastMsg = lastMsgMap.get(g.id);
      const lastReadAt = unreadMap.get(g.id);
      const isDM = g.group_type === "dm";
      const dmUser = dmUserMap.get(g.id);

      let unreadCount = 0;
      if (lastMsg && lastReadAt && new Date(lastMsg.created_at) > new Date(lastReadAt)) {
        unreadCount = 1;
      } else if (lastMsg && !lastReadAt) {
        unreadCount = 1;
      }

      let displayName = g.name;
      let displayAvatar: string | null = g.avatar_url;
      if (isDM && dmUser) {
        displayName = dmUser.display_name;
        displayAvatar = dmUser.avatar_url;
      }

      let preview = "";
      if (lastMsg) {
        if (lastMsg.message_type === "voice") preview = "[语音消息]";
        else if (lastMsg.message_type === "image") preview = "[图片]";
        else if (lastMsg.message_type === "file") preview = "[文件]";
        else preview = lastMsg.content.slice(0, 50);
      }

      return {
        groupId: g.id,
        name: displayName,
        avatarUrl: displayAvatar,
        isDM,
        lastMessage: preview,
        lastMessageAt: lastMsg?.created_at ?? null,
        unread: unreadCount,
      };
    });

    conversations.sort((a, b) => {
      if (!a.lastMessageAt && !b.lastMessageAt) return 0;
      if (!a.lastMessageAt) return 1;
      if (!b.lastMessageAt) return -1;
      return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
    });

    return NextResponse.json({ conversations });
  } catch (e) {
    const message = e instanceof Error ? e.message : "获取会话列表失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
