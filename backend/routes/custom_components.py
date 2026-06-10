from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from database import get_db
from models import CustomComponentCreate, CustomComponentResponse, CircuitData, PortDef

router = APIRouter(prefix="/api/custom-components", tags=["custom-components"])


@router.get("", response_model=list[CustomComponentResponse])
async def list_custom_components():
    db = await get_db()
    cursor = await db.execute("SELECT * FROM custom_components ORDER BY name")
    rows = await cursor.fetchall()
    await db.close()
    return [_row_to_response(r) for r in rows]


@router.post("", response_model=CustomComponentResponse, status_code=201)
async def create_custom_component(body: CustomComponentCreate):
    comp_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    data_json = body.data.model_dump_json()
    inputs_json = json.dumps([p.model_dump() for p in body.inputs])
    outputs_json = json.dumps([p.model_dump() for p in body.outputs])

    db = await get_db()
    try:
        await db.execute(
            "INSERT INTO custom_components (id, name, description, data, inputs, outputs, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (comp_id, body.name, body.description, data_json, inputs_json, outputs_json, now),
        )
        await db.commit()
    except Exception as e:
        await db.close()
        if "UNIQUE" in str(e):
            raise HTTPException(status_code=409, detail=f"Component '{body.name}' already exists")
        raise
    await db.close()

    return CustomComponentResponse(
        id=comp_id,
        name=body.name,
        description=body.description,
        data=body.data,
        inputs=body.inputs,
        outputs=body.outputs,
        created_at=now,
    )


@router.get("/{comp_id}", response_model=CustomComponentResponse)
async def get_custom_component(comp_id: str):
    db = await get_db()
    cursor = await db.execute("SELECT * FROM custom_components WHERE id = ?", (comp_id,))
    row = await cursor.fetchone()
    await db.close()
    if not row:
        raise HTTPException(status_code=404, detail="Custom component not found")
    return _row_to_response(row)


@router.delete("/{comp_id}", status_code=204)
async def delete_custom_component(comp_id: str):
    db = await get_db()
    cursor = await db.execute("DELETE FROM custom_components WHERE id = ?", (comp_id,))
    await db.commit()
    if cursor.rowcount == 0:
        await db.close()
        raise HTTPException(status_code=404, detail="Custom component not found")
    await db.close()


async def load_custom_component_def(name: str):
    db = await get_db()
    cursor = await db.execute("SELECT * FROM custom_components WHERE name = ?", (name,))
    row = await cursor.fetchone()
    await db.close()
    if not row:
        return None
    return _row_to_response(row)


def _row_to_response(row) -> CustomComponentResponse:
    data = CircuitData.model_validate_json(row["data"])
    inputs = [PortDef(**p) for p in json.loads(row["inputs"])]
    outputs = [PortDef(**p) for p in json.loads(row["outputs"])]
    return CustomComponentResponse(
        id=row["id"],
        name=row["name"],
        description=row["description"],
        data=data,
        inputs=inputs,
        outputs=outputs,
        created_at=row["created_at"],
    )
