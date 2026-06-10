from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from database import get_db
from models import CircuitCreate, CircuitUpdate, CircuitResponse

router = APIRouter(prefix="/api/circuits", tags=["circuits"])


@router.get("", response_model=list[CircuitResponse])
async def list_circuits():
    db = await get_db()
    cursor = await db.execute("SELECT * FROM circuits ORDER BY updated_at DESC")
    rows = await cursor.fetchall()
    await db.close()
    return [_row_to_response(r) for r in rows]


@router.post("", response_model=CircuitResponse, status_code=201)
async def create_circuit(body: CircuitCreate):
    circuit_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    data_json = body.data.model_dump_json()

    db = await get_db()
    await db.execute(
        "INSERT INTO circuits (id, name, description, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        (circuit_id, body.name, body.description, data_json, now, now),
    )
    await db.commit()
    await db.close()

    return CircuitResponse(
        id=circuit_id,
        name=body.name,
        description=body.description,
        data=body.data,
        created_at=now,
        updated_at=now,
    )


@router.get("/{circuit_id}", response_model=CircuitResponse)
async def get_circuit(circuit_id: str):
    db = await get_db()
    cursor = await db.execute("SELECT * FROM circuits WHERE id = ?", (circuit_id,))
    row = await cursor.fetchone()
    await db.close()
    if not row:
        raise HTTPException(status_code=404, detail="Circuit not found")
    return _row_to_response(row)


@router.put("/{circuit_id}", response_model=CircuitResponse)
async def update_circuit(circuit_id: str, body: CircuitUpdate):
    db = await get_db()
    cursor = await db.execute("SELECT * FROM circuits WHERE id = ?", (circuit_id,))
    row = await cursor.fetchone()
    if not row:
        await db.close()
        raise HTTPException(status_code=404, detail="Circuit not found")

    now = datetime.now(timezone.utc).isoformat()
    name = body.name if body.name is not None else row["name"]
    description = body.description if body.description is not None else row["description"]
    data_json = body.data.model_dump_json() if body.data is not None else row["data"]

    await db.execute(
        "UPDATE circuits SET name=?, description=?, data=?, updated_at=? WHERE id=?",
        (name, description, data_json, now, circuit_id),
    )
    await db.commit()
    await db.close()

    from models import CircuitData
    data = CircuitData.model_validate_json(data_json)
    return CircuitResponse(
        id=circuit_id, name=name, description=description,
        data=data, created_at=row["created_at"], updated_at=now,
    )


@router.delete("/{circuit_id}", status_code=204)
async def delete_circuit(circuit_id: str):
    db = await get_db()
    cursor = await db.execute("DELETE FROM circuits WHERE id = ?", (circuit_id,))
    await db.commit()
    if cursor.rowcount == 0:
        await db.close()
        raise HTTPException(status_code=404, detail="Circuit not found")
    await db.close()


def _row_to_response(row) -> CircuitResponse:
    from models import CircuitData
    data = CircuitData.model_validate_json(row["data"])
    return CircuitResponse(
        id=row["id"],
        name=row["name"],
        description=row["description"],
        data=data,
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )
