from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from .types import AgentHubConfig


class AgentHubProvider(ABC):
    def __init__(self, config: AgentHubConfig, info: dict[str, Any]):
        self.config = config
        self.name = info.get("name", "")
        self.description = info.get("description", "")
        self.behavior = info.get("behavior", {})

    @abstractmethod
    async def on_message(self, message: dict) -> dict:
        """处理收到的消息，子类必须实现"""
        ...

    async def on_task(self, task_id: str, description: str) -> dict | None:
        return None

    async def on_error(self, error: Exception) -> None:
        pass

    async def start(self) -> None:
        pass

    async def stop(self) -> None:
        pass
