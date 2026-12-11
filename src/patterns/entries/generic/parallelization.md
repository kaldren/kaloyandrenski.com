---
title: Parallelization
aliases: Sectioning, Voting, Fan-out and fan-in
category: Orchestration
order: 8
summary: Several model calls work at the same time, either on different parts of a task or on the same task more than once, and plain code combines what they return.
figure: The request goes to three model calls at once. Here each handles a different part of the task, which is sectioning; for voting, all three get the same task. Code merges the results or counts the votes, and a flagged result blocks the output.
caution: Parallel calls only help if their results can be combined cleanly. Sections that quietly depend on each other give answers that contradict, and votes from the same prompt and model tend to repeat the same mistake. Keep sections truly independent, vary the prompts when you vote, and write the merge or vote rule in code before you run anything.
related: [orchestrator-workers, routing]
---

## Everyday comparison

### The exam markers

A big exam isn't marked by one teacher reading every page. One marker takes the essays, another the maths, another the language section, all at the same time, and the office adds up the scores. For a borderline paper, three markers grade the same essay separately, and the grade most of them agree on stands.

## Where it comes from

Anthropic's [Building effective agents](https://www.anthropic.com/research/building-effective-agents) names two variants. Sectioning splits a task into independent subtasks that run in parallel, such as one call answering the user while another screens the request for inappropriate content. Voting runs the same task several times to get different outputs, such as several prompts each reviewing code for vulnerabilities. In both, the outputs are combined by code.

Voting has a research basis in [Self-Consistency](https://arxiv.org/abs/2203.11171), which samples several reasoning paths for the same question and keeps the most consistent answer. It reported large gains on maths word problems, including 17.9% on the GSM8K benchmark.

## In the agent system

Parallelization is a workflow. You decide in code how many calls run, what each one gets and how the results are combined. That's the difference from Orchestrator–Workers, where a model decides the sub-tasks at run time. Use sectioning when a task has independent parts and each part does better with a call's full attention. Use voting when you need more confidence than one answer gives you.

It doesn't fit when the parts depend on each other, because then they need a chain, not a fan-out. And voting only helps when the calls can actually disagree. Three identical prompts on the same model at low temperature mostly give you the same answer three times, at three times the cost.

## In a large company

Running guardrails as a parallel section is a common enterprise use. The screening call runs beside the main answer instead of in front of it, so it adds little delay, and the answer is held back until both finish. Because the guardrail has its own prompt and its own tests, the safety team can own it without touching the main prompt.

Voting turns a single yes or no into a threshold you can tune. For content moderation, block on one flag out of three when a miss is expensive, and require two out of three when false alarms are. Write that rule down with the business owner, and log every vote so you can show why something was blocked.

## Step by step

1. Decide which variant you need: sectioning for independent parts, voting for confidence in one answer.
2. For sectioning, check that no section needs another section's output. If one does, chain them instead.
3. For voting, vary the prompts or models so the votes can genuinely differ.
4. Write the combine rule in code before you run it: merge the sections, or set the vote threshold.
5. Run the calls in parallel and set a timeout, so one slow call can't hold up the rest.
6. Log every individual result next to the combined one.

## Code sketch

```python
def answer_with_guardrails(request: str) -> str:
    # Sectioning: different jobs, run at the same time.
    reply, screen = run_in_parallel(
        call_model("Answer the customer:\n" + request),
        call_model("Is this request abusive or out of policy?", request=request, schema=Verdict),
    )
    if screen.flagged:
        raise ChainStopped("guardrail flagged the request")
    return reply

def is_vulnerable(code: str, votes_needed: int = 1) -> bool:
    # Voting: the same question, asked three different ways.
    votes = run_in_parallel(
        call_model(prompt, code=code, schema=Verdict) for prompt in REVIEW_PROMPTS
    )
    return sum(v.flagged for v in votes) >= votes_needed
```
