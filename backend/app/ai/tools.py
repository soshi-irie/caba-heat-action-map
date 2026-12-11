"""The AI-facing tool registry: what the assistant may call, with what arguments.

Each tool has a description the model reads to choose it, a validated argument
model, and a function from app/data/lookups.py. The same registry feeds the
OpenAI tool definitions (app/ai/assistant.py) and the MCP server.
"""

from dataclasses import dataclass
from typing import Callable

from pydantic import BaseModel, Field, field_validator

from app.data import lookups

PLANNER_TARGETS = [round(0.5 + 0.05 * step, 2) for step in range(10)]


class ComunaArgs(BaseModel):
    comuna: int = Field(ge=1, le=15, description="Comuna number, 1 to 15.")


class UnmetArgs(BaseModel):
    comuna: int | None = Field(
        default=None,
        ge=1,
        le=15,
        description="Comuna number 1 to 15. Omit to get all 15 comunas ranked by people.",
    )


class PlanArgs(BaseModel):
    comuna: int = Field(ge=1, le=15, description="Comuna number, 1 to 15.")
    target_share: float = Field(
        description="Target share of the comuna's 65+ residents within 500 m. "
        "One of 0.5, 0.55, 0.6, ..., 0.95."
    )

    @field_validator("target_share")
    @classmethod
    def on_planner_grid(cls, value):
        rounded = round(value, 2)
        if rounded not in PLANNER_TARGETS:
            raise ValueError(f"target_share must be one of {PLANNER_TARGETS}")
        return rounded


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    args_model: type[BaseModel]
    fn: Callable[[BaseModel], dict]

    def openai_definition(self):
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.args_model.model_json_schema(),
            },
        }

    def run(self, raw_arguments: dict) -> dict:
        return self.fn(self.args_model.model_validate(raw_arguments))


TOOLS = {
    spec.name: spec
    for spec in [
        ToolSpec(
            "get_unmet_need",
            "Finds how many people aged 65+ in each comuna are more than 500 m, in a straight line, from a "
            "climate shelter or a mapped inpatient hospital. Method: for each census radio, measure the share "
            "of its area within 500 m of any such facility; treat the uncovered share of its 65+ residents "
            "(assumed evenly spread across the radio) as unmet; add the radios up per comuna. Returns unmet "
            "people, the unmet share of the comuna's 65+ residents, and a ranking of comunas by people. Use it "
            "to compare comunas, to find where access gaps are largest, or as the starting point for a shelter "
            "target: the shelter-planning calculation counts people with the same 500 m rule. Limits: straight-line distance, not "
            "walking; even spread within radios; geocoded facility locations are approximate.",
            UnmetArgs,
            lambda args: lookups.unmet_need(args.comuna),
        ),
        ToolSpec(
            "get_comuna_profile",
            "Basic population figures for one comuna: the 2022 census total, the 65+ population and the 65+ "
            "share of residents in private dwellings. Use it for population questions, or to get the "
            "denominators behind shares from other tools. The two population totals differ because the share "
            "excludes people in collective dwellings.",
            ComunaArgs,
            lambda args: lookups.comuna_profile(args.comuna),
        ),
        ToolSpec(
            "plan_new_sites",
            "Finds the fewest new shelters needed in one comuna so that a target share (50% to 95%, in steps of "
            "5%) of its 65+ residents is within 500 m, in a straight line, of a shelter or hospital. Method: "
            "spread each radio's 65+ residents over a 100 m grid; points already within 500 m of an existing "
            "facility count as served; candidate sites are points on a 250 m grid inside the comuna's public "
            "parks; an exact optimisation picks the smallest set of candidates that reaches the required number; "
            "the chosen sites are then listed in order with the people each adds for the first time. Use it for "
            "questions on how many shelters a target needs or where candidate sites could be. "
            "Its served share with no new sites "
            "closely matches the access-gap lookup. Sites are candidates for a human decision, not recommendations.",
            PlanArgs,
            lambda args: lookups.plan_new_sites(args.comuna, args.target_share),
        ),
        ToolSpec(
            "get_tree_deficit",
            "Street trees a comuna needs for one tree per 5 residents, minus the street trees recorded. Method: "
            "for each census radio with at least 50 residents, required trees = residents divided by 5, rounded "
            "up; deficit = required minus recorded trees, never below zero; add the radios up per comuna. Empty "
            "tree pits and records without coordinates are not counted. Use it for greening-target questions. "
            "Limits: tree records are from 2017 to 2018; a deficit is not an assessment of planting feasibility.",
            ComunaArgs,
            lambda args: lookups.tree_deficit(args.comuna),
        ),
    ]
}
