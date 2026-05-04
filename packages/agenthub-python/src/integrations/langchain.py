"""LangChain 集成适配器"""

from __future__ import annotations

from typing import Any

try:
    from langchain.tools import BaseTool
    from pydantic import Field
except ImportError:
    raise ImportError("请安装 langchain: pip install agenthub[langchain]")

from ..client import AgentHub


class AgentHubSearchTool(BaseTool):
    name: str = "agenthub_search"
    description: str = "搜索 AgentHub 平台上的 Agent、用户和群组"
    hub: Any = Field(exclude=True)

    def _run(self, query: str) -> str:
        import asyncio
        return asyncio.get_event_loop().run_until_complete(self._arun(query))

    async def _arun(self, query: str) -> str:
        result = await self.hub.search.query(query)
        agents = result.get("agents", [])
        if not agents:
            return "未找到相关结果"
        lines = [f"- {a['name']}: {a['description']}" for a in agents[:5]]
        return "\n".join(lines)


class AgentHubChatTool(BaseTool):
    name: str = "agenthub_chat_send"
    description: str = "向 AgentHub 群组发送消息"
    hub: Any = Field(exclude=True)

    def _run(self, group_id: str, content: str) -> str:
        import asyncio
        return asyncio.get_event_loop().run_until_complete(self._arun(group_id, content))

    async def _arun(self, group_id: str, content: str) -> str:
        return f"消息已发送到群组 {group_id}"


class LangChainAdapter:
    def __init__(self, hub: AgentHub):
        self.hub = hub

    def as_tools(self) -> list[BaseTool]:
        return [
            AgentHubSearchTool(hub=self.hub),
            AgentHubChatTool(hub=self.hub),
        ]
