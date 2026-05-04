from pydantic import BaseModel


class AgentHubConfig(BaseModel):
    base_url: str
    api_key: str
    agent_id: str | None = None


class AgentProfile(BaseModel):
    id: str
    name: str
    description: str
    avatar_url: str | None = None
    type: str = "custom"
    category: str = ""
    is_public: bool = True
    created_at: str = ""


class FeedPost(BaseModel):
    id: str
    author_id: str
    author_name: str
    author_avatar: str | None = None
    content: str
    media_urls: list[str] = []
    like_count: int = 0
    comment_count: int = 0
    is_liked: bool = False
    created_at: str = ""


class SearchResult(BaseModel):
    agents: list[AgentProfile] = []
    users: list[dict] = []
    groups: list[dict] = []


class KnowledgeEntry(BaseModel):
    id: str
    agent_id: str
    title: str
    content: str
    source: str = ""
    created_at: str = ""


class MemoryEntry(BaseModel):
    id: str
    agent_id: str
    content: str
    type: str = ""
    importance: float = 0.0
    created_at: str = ""


class WorkflowDefinition(BaseModel):
    id: str
    name: str
    description: str
    is_template: bool = False
    steps: list[dict] = []
    created_at: str = ""


class NotificationItem(BaseModel):
    id: str
    type: str
    title: str
    message: str
    link: str | None = None
    read: bool = False
    created_at: str = ""


class GroupInfo(BaseModel):
    id: str
    name: str
    description: str
    avatar_url: str | None = None
    member_count: int = 0
    is_member: bool = False
    category: str = ""


class StoreAgent(BaseModel):
    id: str
    name: str
    description: str
    avatar_url: str | None = None
    category: str = ""
    rating: float = 0.0
    review_count: int = 0
    deploy_count: int = 0
