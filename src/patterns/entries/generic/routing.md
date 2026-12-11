---
title: Routing
aliases: Router, Intent classification, Model routing
category: Orchestration
order: 7
summary: A first step works out what kind of request has come in and sends it to the one handler built for that kind, each with its own prompt, tools or model.
figure: The router classifies the request and sends it down exactly one of three routes, each with its own prompt and tools, and the chosen route writes the answer. A request the router isn't sure about goes to a person instead of a guess.
caution: A router fails quietly. A misrouted request still gets a fluent answer from the wrong handler, so nobody notices until a refund request gets a troubleshooting guide. Measure the router on its own with labelled real requests, give it an "unsure" option, and send low-confidence cases to a person or a general route.
related: [parallelization, augmented-llm]
---

## Everyday comparison

### The hospital triage desk

At the emergency room, the triage nurse doesn't treat anyone. They ask a few questions, decide what kind of case it is, and send the patient to the right place: the fracture clinic, the cardiac unit, or the waiting room with a paracetamol. Each department is good at one kind of case. When the nurse can't tell, they call a doctor instead of guessing.

## Where it comes from

Anthropic's [Building effective agents](https://www.anthropic.com/research/building-effective-agents) describes routing as a workflow that classifies an input and sends it to a specialised follow-up task. Its point is separation of concerns: tuning one prompt for every kind of input tends to make it worse at some of them. Its examples are customer service queries split into general questions, refund requests and technical support, and easy questions sent to a small model while hard ones go to a more capable one.

That second use has its own research line. [RouteLLM](https://arxiv.org/abs/2406.18665) trains routers that choose between a strong and a weak model per query, and reports cutting costs by more than half in some cases without lowering answer quality.

## In the agent system

Routing is a workflow. The router makes one decision, which route, and code does the rest. The router can be a model call, a traditional classifier, or even keyword rules; use the cheapest one that classifies accurately. Each route can be anything: a single prompt, a chain, or a full agent with its own tools.

The difference from Orchestrator–Workers is that a router picks one path and steps aside. It doesn't split the task or combine results. It fits when requests fall into clear categories that are better handled separately. It doesn't fit when the categories overlap so much that the router can't tell them apart, because every routing mistake becomes a wrong answer downstream.

## In a large company

Routes are a clean place to draw security lines. The refund route gets the payment tools and the general route gets none, so a confused general question can never trigger a refund. Each route can also have its own owner, prompt version and tests, which lets teams change their part without retesting everything.

Model routing is one of the cheapest cost levers you have, because most traffic is usually easy. Log the route and the router's confidence for every request, and review the misroutes each week. They show you where a new category is forming before your users complain about it.

## Step by step

1. List the categories from real traffic, not from guesses, and write one clear definition for each.
2. Build a labelled test set of real requests and measure the router's accuracy before you build any route.
3. Give each route its own prompt, tools and model, with only the access that category needs.
4. Have the router return a category and a confidence, with "unsure" as an allowed answer.
5. Send unsure and low-confidence requests to a person or a safe general route, never to a best guess.
6. Log every routing decision and review the misroutes regularly.

## Code sketch

```python
ROUTES = {
    "refund": lambda req: run_worker(req, tools=["orders", "refunds"]),
    "technical": lambda req: run_worker(req, tools=["docs", "logs"]),
    "general": lambda req: call_model("Answer briefly:\n" + req, model="small"),
}

def route(request: str, min_confidence: float = 0.8) -> str:
    choice = call_model(
        "Classify this request as refund, technical, general or unsure.",
        request=request,
        schema=RouteChoice,
    )
    # Never guess: unclear requests go to a person.
    if choice.category == "unsure" or choice.confidence < min_confidence:
        raise NeedsHumanReview(request, choice)
    return ROUTES[choice.category](request)
```
