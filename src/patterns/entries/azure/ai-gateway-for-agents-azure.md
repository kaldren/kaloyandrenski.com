---
title: AI Gateway for Agents on Azure
aliases: Azure AI Gateway, Governed Model and MCP Access on Azure
category: Security & Governance
order: 3
summary: Azure AI Gateway is the one managed entry point for an agent's models and MCP tools, where agents on Container Apps act as their own Microsoft Entra Agent IDs to call a model alias and allow-listed MCP servers, while the gateway checks each agent identity's roles, applies its limits and signs in to Foundry and the tools itself.
figure: Each agent on Container Apps gets a token for its own Agent ID. A user asks the concierge, which hands order questions to the orders agent over A2A. Every model call goes through a model alias on AI Gateway to Foundry, every tool call goes through an allow-listed read or write MCP server on AI Gateway to the shop MCP server, and only the shop MCP server touches Cosmos DB.
caution: The gateway becomes a dependency of every agent behind it, and private networking for it is still in preview, so the MCP backend has to stay reachable from the internet. Lock that backend to a key or identity only the gateway holds, check region support before you commit, and plan what your agents do when the gateway returns 429s or is unavailable.
services:
  - name: Azure Container Apps
    role: Runs the concierge and orders agents and the shop MCP server, each app with its own managed identity.
  - name: Azure AI Gateway
    role: The one entry point for model and tool traffic. It checks the caller's Entra token, applies limits per identity, routes the model alias and publishes allow-listed MCP servers.
  - name: Microsoft Foundry
    role: Hosts the model deployment behind the alias, which the gateway calls with its own managed identity.
  - name: Azure Cosmos DB
    role: Stores the orders. Only the shop MCP server's managed identity has a data role on it and keys are off, so agents reach the data only through gateway tools.
  - name: Microsoft Entra Agent ID
    role: Gives each agent its own agent identity, created from a blueprint that trusts the container app's managed identity, so the gateway's roles and limits, the orders agent's app roles and the sign-in logs all see the agent, not the container.
  - name: Microsoft Entra ID
    role: Managed identities for the container apps and the gateway, the AI Gateway Models User and Tools User roles on each agent identity, and the Orders.Read and Orders.Write app roles on the orders agent's API.
  - name: Application Insights
    role: Collects OpenTelemetry traces from both agents, so one trace follows a question across the A2A hop, the model calls and the tool calls.
implements: [augmented-llm, routing]
related: [multi-agent-orchestration-azure, enterprise-chatbot-azure]
demo: https://github.com/kaldren/ai-gw-demo
---

## Scenario

Once several teams build agents, every agent ends up with its own model keys, its own copy of the tool connections and no shared limits. Nobody can say which agent spent the tokens, and swapping a model means changing code. Azure AI Gateway, generally available since November 2026 as its own product next to API Management, puts one managed endpoint in front of models and MCP tools. Each agent gets an augmented model, with a model and tools, and the gateway routes the model name it asks for to the right deployment.

This design follows Microsoft's AI Gateway docs and quickstart: a Foundry provider, a registered model, an alias and API keys or Entra access. On top of it, I add two agents and an MCP server on Container Apps, built and tested in my demo below, to answer one design question: which agent traffic should go through the gateway? Model and tool calls do. Agent-to-agent calls don't, because AI Gateway has no A2A support yet. The demo also answers a second question: how does each agent get its own identity and rights? Each agent acts as a Microsoft Entra Agent ID, not as its container app.

## How it works

1. The user asks the concierge agent on Container Apps a question, such as "Where is order 1001, and can I still return it?"
2. The concierge exchanges its container app's managed identity for a token of its agent identity, such as `concierge-retail`, and calls its model by alias. AI Gateway checks that agent identity's token and its AI Gateway Models User role on the alias, applies the token and request limits, and forwards the call to the Foundry deployment with the gateway's own managed identity.
3. For the return policy, the concierge calls the `policy-tools` MCP server on the gateway. Its allow list publishes only the policy tools, and the gateway signs in to the shop MCP server with a key the agents never see.
4. The concierge can't see orders, so it asks the orders agent directly over A2A, inside the Container Apps environment, with a token of its agent identity for the orders agent's API. The orders agent checks that the token holds the `Orders.Read` app role.
5. The orders agent, acting as its own agent identity `orders-agent`, calls the same model alias and the `orders-tools` MCP server, whose shop MCP server reads the order from Cosmos DB. Changes go through the separate `orders-write-tools` server, which the orders agent offers only to callers whose token holds `Orders.Write`.
6. The concierge combines both answers and replies to the user.

## Security and identity

- Each agent acts as a Microsoft Entra Agent ID, not as its container app. A managed identity only tells the gateway which container called; an agent identity tells it which agent did, and one container can run several agent identities with different rights. Every agent identity has a human sponsor who answers for it, Conditional Access policies can target agents, and Entra blocks high-privilege directory roles and Graph permissions for agents.
- No agent holds a secret. The container app's managed identity is a federated credential on the agent's blueprint and holds no gateway role itself. The agent trades it for a blueprint token, then for a token of its agent identity, and the gateway sees the agent identity as the caller.
- Grant AI Gateway Models User on the alias and AI Gateway Tools User on one MCP server to each agent identity, not on the whole gateway. Publish one backend as several gateway MCP servers with different allow lists, such as separate read and write servers, so each agent sees only the tools its job needs. Blueprints can't hold Azure roles. A new agent identity gets tokens but starts with no access, so the gateway refuses it until you grant a role. Gateway runtime API keys grant gateway-wide access, so keep them for quick tests.
- The A2A hop bypasses the gateway, and internal ingress is a network boundary, not authentication. The orders agent's blueprint is also its API, with `Orders.Read` and `Orders.Write` app roles. Entra issues a token without the role to an agent identity that has none, so the orders agent must check the role itself. Validate tokens with a maintained library such as the Auth SDK sidecar, set assignment required on the API, and move an agent behind API Management as an A2A agent API once other teams call it.

## Reliability and operations

- An alias can list several backend models with priorities, weights and failure rules, so throttling on one deployment can fail over to another without changing an agent.
- Requests over a limit get a `429`, or a `403` for daily and cost limits. Make agents treat these as expected answers and back off, instead of retrying in a tight loop.
- Send OpenTelemetry from both agents to Application Insights, so one trace follows a question across the A2A hop. Configure the gateway's own telemetry destination too, before you rely on its usage data. Entra sign-in logs add every token request per agent identity, and disabling a blueprint stops all its agent identities during an incident.
- Grants take time: in the demo, an Azure role took about a minute to reach the gateway, and an app role took under a minute to appear in new tokens. Wait for both before a test run, and don't read an early `403` as a broken setup.

## Cost

- Model tokens are billed by Foundry as before. A request the gateway blocks never reaches the model, so it costs no tokens.
- The gateway itself is free up to 10,000 requests a month. Above that it costs $500 a month per gateway with 10 million requests included, plus $20 per extra million. Paid billing starts on January 1, 2027.
- Set token limits per agent identity, and a cost limit on estimated spend where you need a budget. Count every model and tool call: one agent question can be several gateway requests.
- Agent ID is available to every Microsoft Entra tenant, so agent identities add no cost. Conditional Access and ID Protection for agents need Microsoft Agent 365 or Microsoft 365 E7 licenses.

## Learn more

- [What is AI Gateway?](https://learn.microsoft.com/azure/ai-gateway/overview), the product overview.
- [AI Gateway concepts](https://learn.microsoft.com/azure/ai-gateway/concepts), on providers, aliases, federated MCP servers and the three access relationships.
- [AI Gateway and Azure API Management service](https://learn.microsoft.com/azure/ai-gateway/compare-api-management-service), on when to use which, or both.
- [What is Microsoft Entra Agent ID?](https://learn.microsoft.com/entra/agent-id/what-is-microsoft-entra-agent-id), on agent identities, blueprints and the security controls that come with them.
- [Azure AI Gateway is now generally available](https://techcommunity.microsoft.com/blog/integrationsonazureblog/azure-ai-gateway-is-now-generally-available-ship-faster-stay-in-control/4572644), the launch post with pricing, regions and what is still in preview.
