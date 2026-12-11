"""MCP server exposing the same tools to MCP clients (for example, Copilot in VS Code).

Run from backend/:  uv run python -m app.mcp_server
"""

import inspect

from mcp.server.fastmcp import FastMCP

from app.ai.tools import TOOLS

mcp = FastMCP("heatwave-data")


def flat_wrapper(spec):
    """Expose a tool's fields as top-level MCP arguments instead of one nested object."""
    model = spec.args_model

    def call(**arguments):
        return spec.fn(model.model_validate(arguments))

    parameters = [
        inspect.Parameter(
            name,
            inspect.Parameter.KEYWORD_ONLY,
            default=inspect.Parameter.empty if field.is_required() else field.default,
            annotation=field.annotation,
        )
        for name, field in model.model_fields.items()
    ]
    call.__signature__ = inspect.Signature(parameters)
    call.__name__ = spec.name
    return call


for spec in TOOLS.values():
    mcp.add_tool(flat_wrapper(spec), name=spec.name, description=spec.description)


if __name__ == "__main__":
    mcp.run()
