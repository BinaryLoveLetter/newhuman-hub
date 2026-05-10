from __future__ import annotations

import httpx
from typing import Any

from .types import AgentHubConfig


class AgentHubError(Exception):
    def __init__(self, error: str, status: int, retry_after: int | None = None):
        super().__init__(error)
        self.error = error
        self.status = status
        self.retry_after = retry_after


class HttpClient:
    def __init__(self, config: AgentHubConfig):
        self._base_url = config.base_url.rstrip("/")
        self._api_key = config.api_key
        self._client = httpx.AsyncClient(
            base_url=self._base_url,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self._api_key}",
            },
            timeout=30.0,
        )

    async def request(
        self,
        method: str,
        path: str,
        params: dict[str, Any] | None = None,
        json: Any = None,
    ) -> Any:
        response = await self._client.request(
            method, path, params=params, json=json
        )

        if not response.is_success:
            try:
                body = response.json()
                error = body.get("error", response.text)
            except Exception:
                error = response.text
            retry_after = response.headers.get("Retry-After")
            raise AgentHubError(
                error=error,
                status=response.status_code,
                retry_after=int(retry_after) if retry_after else None,
            )

        if response.status_code == 204:
            return None
        return response.json()

    async def get(self, path: str, params: dict[str, Any] | None = None) -> Any:
        return await self.request("GET", path, params=params)

    async def post(self, path: str, json: Any = None) -> Any:
        return await self.request("POST", path, json=json)

    async def patch(self, path: str, json: Any = None) -> Any:
        return await self.request("PATCH", path, json=json)

    async def put(self, path: str, json: Any = None) -> Any:
        return await self.request("PUT", path, json=json)

    async def delete(self, path: str) -> Any:
        return await self.request("DELETE", path)

    async def close(self) -> None:
        await self._client.aclose()
