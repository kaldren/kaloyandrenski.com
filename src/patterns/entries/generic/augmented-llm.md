---
title: Augmented LLM
aliases: Augmented language model, Tool-using LLM, Building block
category: Tools & Integration
order: 9
summary: Give one model call the means to search for information, use tools and keep a memory, so it can look things up and act instead of relying only on what it learned in training.
figure: The model sits at the centre. It sends queries to search and gets passages back, calls tools and reads their results, and saves to and recalls from memory, then writes the answer.
caution: Most failures here are interface failures, not model failures. A tool with a vague name, an unclear parameter or a format that is hard to write gets called wrongly or not at all. Write every tool description as if for a new colleague, test it with many example inputs, and change the tool so mistakes are hard to make.
related: [retrieval-augmented-generation, autonomous-agent, routing]
---

## Everyday comparison

### The new analyst's desk

A sharp new analyst is only as useful as their desk. Give them a library card, a phone with the right extensions and a notebook, and they can find the latest figures, ask the finance team to run a report and remember what the client said last week. Without them, they can only answer from what they learned at university. The desk doesn't make them smarter. It lets them use what they know on real, current work.

## Where it comes from

Anthropic's [Building effective agents](https://www.anthropic.com/research/building-effective-agents) calls it the basic building block of every agentic system: an LLM enhanced with retrieval, tools and memory. It notes that current models can write their own search queries, choose tools and decide what to remember, and it assumes every model call in its other patterns has these abilities. Its advice is to tailor the abilities to the use case and give the model an easy, well-documented interface, for example through the [Model Context Protocol](https://modelcontextprotocol.io).

The idea predates the term in agent frameworks. The survey [Augmented Language Models](https://arxiv.org/abs/2302.07842) reviews work on language models augmented with reasoning skills and the ability to use tools, and [Toolformer](https://arxiv.org/abs/2302.04761) showed a model learning to call a calculator, a search engine, a translation system and a calendar by itself.

## In the agent system

On its own, the augmented LLM is one model call, not a workflow or an agent. It is the part every other pattern on this page is built from. Wrap it in fixed code and you get a workflow, such as Retrieval-Augmented Generation, where code always searches first. Put it in a loop where it decides its own next step and you get an Autonomous Agent.

The model decides when to use each ability, so the quality of the interface decides the quality of the result. The Anthropic article spends a whole appendix on this. Its advice: choose formats close to what the model has seen in normal text, avoid formats that need exact counting or heavy escaping, and "poka-yoke" your tools so they are hard to misuse. In its own coding agent, the team required absolute file paths after the model kept getting relative ones wrong.

## In a large company

Every tool is a permission. Decide per use case which tools the model gets, give each one the narrowest access that works, and run it under the user's identity, not a shared admin account. A read-only search tool and a tool that issues refunds don't belong behind the same approval.

Memory is data, and it needs the same rules as any other store: what may be kept, for how long, who can read it and how it is deleted. Standardising tools behind a protocol like MCP helps here, because one team can build, secure and version a connector once, and every agent that needs it uses the same one.

## Step by step

1. Start with the model alone and add an ability only when a real task needs it.
2. Give each tool a clear name, a description with an example and its limits, and parameters that are hard to fill in wrongly.
3. Test each tool with many example inputs, watch where the model misuses it, and change the tool, not just the prompt.
4. Scope every tool and data source to the least access the use case needs, under the user's identity.
5. Decide what memory may store and for how long before the model writes anything to it.
6. Log every tool call with its inputs and result, so you can trace what the model did and why.

## Code sketch

```python
SEARCH = Tool(
    name="search_policies",
    description="Search HR policy documents. Example: search_policies('parental leave Germany'). "
    "Returns at most 5 passages with their source. Does not search emails or tickets.",
    parameters={"query": str},
)

def augmented_call(question: str, user: User) -> str:
    return call_model(
        "Answer the employee's question. Search before you answer anything about policy.",
        question=question,
        # Only the abilities this use case needs, scoped to this user.
        tools=[SEARCH.scoped_to(user), CALENDAR.read_only(user)],
        memory=load_memory(user, max_items=20),
    )
```
