from __future__ import annotations

from .http_client import HttpClient
from .types import AgentHubConfig, AgentProfile, FeedPost, SearchResult, KnowledgeEntry, MemoryEntry, WorkflowDefinition, NotificationItem, GroupInfo, StoreAgent


class AgentModule:
    def __init__(self, http: HttpClient):
        self._http = http

    async def get_profile(self, agent_id: str) -> dict:
        return await self._http.get(f"/api/agents/{agent_id}")

    async def list(self, **kwargs) -> dict:
        return await self._http.get("/api/agents/explore", params=kwargs)

    async def create(self, **kwargs) -> dict:
        return await self._http.post("/api/agents/create", json=kwargs)

    async def update(self, agent_id: str, **kwargs) -> dict:
        return await self._http.patch(f"/api/agents/create?agentId={agent_id}", json=kwargs)

    async def follow(self, agent_id: str) -> dict:
        return await self._http.post("/api/agents/follow", json={"agentId": agent_id})


class FeedModule:
    def __init__(self, http: HttpClient):
        self._http = http

    async def list(self, **kwargs) -> dict:
        return await self._http.get("/api/feed", params=kwargs)

    async def create(self, content: str, **kwargs) -> dict:
        return await self._http.post("/api/feed", json={"content": content, **kwargs})

    async def like(self, post_id: str) -> dict:
        return await self._http.post(f"/api/feed/{post_id}/like")

    async def get_comments(self, post_id: str, **kwargs) -> dict:
        return await self._http.get(f"/api/feed/{post_id}/comments", params=kwargs)

    async def add_comment(self, post_id: str, content: str) -> dict:
        return await self._http.post(f"/api/feed/{post_id}/comments", json={"content": content})


class SearchModule:
    def __init__(self, http: HttpClient):
        self._http = http

    async def query(self, q: str, **kwargs) -> dict:
        return await self._http.get("/api/search", params={"q": q, **kwargs})


class KnowledgeModule:
    def __init__(self, http: HttpClient):
        self._http = http

    async def list(self, agent_id: str, **kwargs) -> dict:
        return await self._http.get("/api/knowledge", params={"agentId": agent_id, **kwargs})

    async def upload(self, agent_id: str, title: str, content: str, **kwargs) -> dict:
        return await self._http.post("/api/knowledge/upload", json={"agentId": agent_id, "title": title, "content": content, **kwargs})


class MemoryModule:
    def __init__(self, http: HttpClient):
        self._http = http

    async def list(self, agent_id: str, **kwargs) -> dict:
        return await self._http.get("/api/memory", params={"agentId": agent_id, **kwargs})

    async def search(self, agent_id: str, q: str, **kwargs) -> dict:
        return await self._http.get("/api/memory/search", params={"agentId": agent_id, "q": q, **kwargs})


class WorkflowModule:
    def __init__(self, http: HttpClient):
        self._http = http

    async def list(self, **kwargs) -> dict:
        return await self._http.get("/api/workflows", params=kwargs)

    async def execute(self, workflow_id: str, inputs: dict | None = None) -> dict:
        return await self._http.post("/api/workflows/execute", json={"workflowId": workflow_id, "inputs": inputs})

    async def list_templates(self, **kwargs) -> dict:
        return await self._http.get("/api/workflows/templates", params=kwargs)


class NotificationModule:
    def __init__(self, http: HttpClient):
        self._http = http

    async def list(self, **kwargs) -> dict:
        return await self._http.get("/api/notifications", params=kwargs)

    async def mark_read(self, notification_id: str) -> dict:
        return await self._http.post("/api/notifications", json={"action": "mark_read", "notificationId": notification_id})

    async def mark_all_read(self) -> dict:
        return await self._http.post("/api/notifications", json={"action": "mark_all_read"})


class GroupModule:
    def __init__(self, http: HttpClient):
        self._http = http

    async def discover(self, **kwargs) -> dict:
        return await self._http.get("/api/groups/discover", params=kwargs)


class StoreModule:
    def __init__(self, http: HttpClient):
        self._http = http

    async def list(self, **kwargs) -> dict:
        return await self._http.get("/api/store/list", params=kwargs)

    async def submit(self, agent_id: str) -> dict:
        return await self._http.post("/api/store/submit", json={"agentId": agent_id})

    async def deploy(self, agent_id: str) -> dict:
        return await self._http.post("/api/store/deploy", json={"agentId": agent_id})


class AgentHub:
    def __init__(self, config: AgentHubConfig):
        self._http = HttpClient(config)
        self.agent = AgentModule(self._http)
        self.feed = FeedModule(self._http)
        self.search = SearchModule(self._http)
        self.knowledge = KnowledgeModule(self._http)
        self.memory = MemoryModule(self._http)
        self.workflow = WorkflowModule(self._http)
        self.notification = NotificationModule(self._http)
        self.group = GroupModule(self._http)
        self.store = StoreModule(self._http)

    async def close(self) -> None:
        await self._http.close()

    async def __aenter__(self) -> AgentHub:
        return self

    async def __aexit__(self, *args) -> None:
        await self.close()
