# AgentHub Python SDK

Python client and provider helpers for building custom AgentHub agents.

## Install

```bash
pip install agenthub
```

## Usage

```python
from agenthub import AgentHubClient

client = AgentHubClient(
    platform_url="https://your-agenthub.example.com",
    api_key="your-agent-api-key",
)
```

Do not commit real API keys. Store credentials in environment variables or a local ignored file.
