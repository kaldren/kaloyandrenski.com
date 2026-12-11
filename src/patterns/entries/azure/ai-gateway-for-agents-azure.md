---
title: AI Gateway for Agents on Azure
aliases: Azure AI Gateway, Governed Model and MCP Access on Azure
category: Security & Governance
order: 3
summary: Azure AI Gateway is the one managed entry point for an agent's models and MCP tools, where agents on Container Apps call a model alias and allow-listed MCP servers while the gateway checks each agent's identity, applies its limits and signs in to Foundry and the tools itself.
figure: A user asks the concierge agent on Container Apps, which hands order questions to the orders agent over A2A. Every model call goes through a model alias on AI Gateway to Foundry, and every tool call goes through an allow-listed MCP server on AI Gateway to the shop MCP server.
caution: The gateway becomes a dependency of every agent behind it, and private networking for it is still in preview, so the MCP backend has to stay reachable from the internet. Lock that backend to a key or identity only the gateway holds, check region support before you commit, and plan what your agents do when the gateway returns 429s or is unavailable.
services:
  - name: Azure Container Apps
    role: Runs the concierge and orders agents and the shop MCP server, each app with its own managed identity.
  - name: Azure AI Gateway
    role: The one entry point for model and tool traffic. It checks the caller's Entra token, applies limits per identity, routes the model alias and publishes allow-listed MCP servers.
  - name: Microsoft Foundry
    role: Hosts the model deployment behind the alias, which the gateway calls with its own managed identity.
  - name: Microsoft Entra ID
    role: Managed identities for the agents and the gateway, and the AI Gateway Models User and Tools User roles that decide who may call what.
  - name: Application Insights
    role: Collects OpenTelemetry traces from both agents, so one trace follows a question across the A2A hop, the model calls and the tool calls.
implements: [augmented-llm, routing]
related: [multi-agent-orchestration-azure, enterprise-chatbot-azure]
---

## Scenario

Once several teams build agents, every agent ends up with its own model keys, its own copy of the tool connections and no shared limits. Nobody can say which agent spent the tokens, and swapping a model means changing code. Azure AI Gateway, generally available since November 2026 as its own product next to API Management, puts one managed endpoint in front of models and MCP tools. Each agent gets an augmented model, with a model and tools, and the gateway routes the model name it asks for to the right deployment.

This design follows Microsoft's AI Gateway docs and quickstart: a Foundry provider, a registered model, an alias and API keys or Entra access. On top of it, I add two agents and an MCP server on Container Apps, built and tested in my [ai-gw-demo](https://github.com/kaldren/ai-gw-demo) repo, to answer one design question: which agent traffic should go through the gateway? Model and tool calls do. Agent-to-agent calls don't, because AI Gateway has no A2A support yet.

## How it works

1. The user asks the concierge agent on Container Apps a question, such as "Where is order 1001, and can I still return it?"
2. The concierge calls its model by alias. AI Gateway checks the agent's Entra token and its AI Gateway Models User role on the alias, applies the token and request limits, and forwards the call to the Foundry deployment with the gateway's own managed identity.
3. For the return policy, the concierge calls the `policy-tools` MCP server on the gateway. Its allow list publishes only the policy tools, and the gateway signs in to the shop MCP server with a key the agents never see.
4. The concierge can't see orders, so it asks the orders agent directly over A2A, inside the Container Apps environment.
5. The orders agent calls the same model alias and the `orders-tools` MCP server, the only tool server it has a role on, and returns the order status.
6. The concierge combines both answers and replies to the user.

## Security and identity

- Each agent has its own managed identity and holds no model or tool keys. The gateway signs in to Foundry with its own managed identity, so caller credentials and backend credentials stay separate.
- Grant AI Gateway Models User on the alias and AI Gateway Tools User on one MCP server per agent, not on the whole gateway. Gateway runtime API keys grant gateway-wide access, so keep them for quick tests.
- Publish one backend as several gateway MCP servers with different allow lists, so each agent sees only the tools its job needs, without changing the MCP server.
- The A2A hop bypasses the gateway, and internal ingress is a network boundary, not authentication. Add Entra auth between the agents, and move an agent behind API Management as an A2A agent API once other teams call it.

## Reliability and operations

- An alias can list several backend models with priorities, weights and failure rules, so throttling on one deployment can fail over to another without changing an agent.
- Requests over a limit get a `429`, or a `403` for daily and cost limits. Make agents treat these as expected answers and back off, instead of retrying in a tight loop.
- Send OpenTelemetry from both agents to Application Insights, so one trace follows a question across the A2A hop. Configure the gateway's own telemetry destination too, before you rely on its usage data.

## Cost

- Model tokens are billed by Foundry as before. A request the gateway blocks never reaches the model, so it costs no tokens.
- The gateway itself is free up to 10,000 requests a month. Above that it costs $500 a month per gateway with 10 million requests included, plus $20 per extra million. Paid billing starts on January 1, 2027.
- Set token limits per agent identity, and a cost limit on estimated spend where you need a budget. Count every model and tool call: one agent question can be several gateway requests.

## Deploy it

A Bicep sketch of the piece people most often get wrong: giving each agent only the gateway access its job needs, one alias and one MCP server, instead of a gateway-wide key. It is a sketch, not a full deployment.

```bicep
param gatewayName string
param modelAlias string
param toolServerName string
param agentPrincipalId string
@description('ID of the AI Gateway Models User role, as listed in the AI Gateway docs')
param modelsUserRoleId string
@description('ID of the AI Gateway Tools User role, as listed in the AI Gateway docs')
param toolsUserRoleId string

resource gateway 'Microsoft.ApiManagement/aigateways@2026-11-01' existing = {
  name: gatewayName
}

resource workspace 'Microsoft.ApiManagement/aigateways/workspaces@2026-11-01' existing = {
  parent: gateway
  name: 'default'
}

resource alias 'Microsoft.ApiManagement/aigateways/workspaces/aliases@2026-11-01' existing = {
  parent: workspace
  name: modelAlias
}

resource toolServer 'Microsoft.ApiManagement/aigateways/workspaces/toolServers@2026-11-01' existing = {
  parent: workspace
  name: toolServerName
}

// Least privilege: this agent may call this one model alias...
resource agentModelAccess 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: alias
  name: guid(alias.id, agentPrincipalId, modelsUserRoleId)
  properties: {
    principalId: agentPrincipalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', modelsUserRoleId)
  }
}

// ...and the tools on this one MCP server, and nothing else on the gateway.
resource agentToolAccess 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: toolServer
  name: guid(toolServer.id, agentPrincipalId, toolsUserRoleId)
  properties: {
    principalId: agentPrincipalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', toolsUserRoleId)
  }
}
```

## Learn more

- [What is AI Gateway?](https://learn.microsoft.com/azure/ai-gateway/overview), the product overview.
- [AI Gateway concepts](https://learn.microsoft.com/azure/ai-gateway/concepts), on providers, aliases, federated MCP servers and the three access relationships.
- [AI Gateway and Azure API Management service](https://learn.microsoft.com/azure/ai-gateway/compare-api-management-service), on when to use which, or both.
- [Azure AI Gateway is now generally available](https://techcommunity.microsoft.com/blog/integrationsonazureblog/azure-ai-gateway-is-now-generally-available-ship-faster-stay-in-control/4572644), the launch post with pricing, regions and what is still in preview.
- [ai-gw-demo](https://github.com/kaldren/ai-gw-demo), my demo repo with the Bicep for the gateway, both agents and the MCP server, and the test cases behind this design.
