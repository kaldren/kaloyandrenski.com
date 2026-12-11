---
title: Autonomous Agent
aliases: Agent loop, Tool-use loop, ReAct agent
category: Orchestration
order: 10
summary: A model works in a loop on an open-ended task, choosing its own next action, checking the result in the real environment and carrying on until the task is done or a limit is hit.
figure: The agent takes the task and loops with its environment, taking an action and reading the result each time. When it says it's done, a stop rule checks the goal and the step limit. If it isn't done it keeps going, and at checkpoints or blockers it asks a person.
caution: An agent's mistakes compound. A wrong step early on becomes the starting point for every step after it, and each step costs money. Make it check progress against real results such as tests or tool output, cap its steps and spend, and test it in a sandbox before it touches anything that matters.
related: [augmented-llm, reflection]
---

## Everyday comparison

### The locum doctor

A locum doctor covering a ward gets a short briefing and is then left to it. They examine a patient, order a test, read the result and decide what to do next. Nobody hands them a script, because no two patients follow the same path. They check in with the consultant when something is beyond them, and they hand over at the end of the shift whether or not every case is solved.

## Where it comes from

Anthropic's [Building effective agents](https://www.anthropic.com/research/building-effective-agents) separates workflows, where code decides the steps, from agents, where the model directs its own process and tool use. It describes an agent as "typically just LLMs using tools based on environmental feedback in a loop". The agent starts from a person's request, plans and acts on its own, gets "ground truth" from the environment at each step, pauses for human input at checkpoints or blockers, and stops when it is done or hits a limit such as a maximum number of steps. Its examples are a coding agent that resolves SWE-bench tasks and its computer use reference implementation.

The loop of thinking, acting and observing was shaped by [ReAct](https://arxiv.org/abs/2210.03629), which had the model interleave reasoning with actions. On two interactive benchmarks it beat imitation and reinforcement learning methods by 34 and 10 points of absolute success rate.

## In the agent system

This is the one pattern on this page that is an agent, not a workflow: the model decides what happens next, how many steps it takes and when it's done. The code around it is small. It runs the loop, executes the tools, and enforces the stop rules. The difference from Orchestrator–Workers is that there's no fixed split into sub-tasks; one agent keeps going until it gets there.

It fits open-ended problems where you can't predict the number of steps or hard-code the path, and where you can trust the model's decisions. Coding and customer support are good fits because results can be checked: tests pass or a ticket is resolved. If you can write the steps down in advance, use a workflow instead. It will be cheaper, faster and easier to debug.

## In a large company

Autonomy is a scope you grant, not a switch. Start the agent in a sandbox with read-only tools, then add write access one tool at a time as its record earns it. Put a human approval in front of anything that is hard to undo, such as sending money, deleting data or emailing a customer, no matter how well the agent has done so far.

Treat each run as something you have to explain later. Log the full trajectory, every thought it shares, every tool call and every result, and keep the agent's plan visible to the people who use it. The Anthropic article lists transparency about the agent's planning as one of its three core principles, next to simplicity and well-tested tools.

## Step by step

1. Check that a workflow really can't do the job, because an agent costs more and is harder to predict.
2. Give the agent a clear goal, a well-documented set of tools and a way to check its own progress, such as tests.
3. Run it in a sandbox first, with read-only tools, and widen access only as it proves itself.
4. Require human approval for any action that is hard to undo.
5. Cap the number of steps, the tokens and the wall-clock time, and hand over to a person when a cap is hit.
6. Log the full trajectory of every run.

## Code sketch

```python
def run_agent(task: str, max_rounds: int = 30) -> str:
    history = [task]
    for _ in range(max_rounds):
        step = call_model("Decide the next action, or finish.", history=history, tools=TOOLS, schema=Step)
        if step.finished:
            # Don't take its word for it: check against the environment.
            if run_checks(task, step.answer).passed:
                return step.answer
            history.append("Checks failed. Keep going.")
            continue
        if step.action.needs_approval:
            raise NeedsHumanReview(task, history)
        # Ground truth comes from the environment, not the model.
        history += [step.action, run_tool(step.action)]
    raise NeedsHumanReview(task, history)
```
