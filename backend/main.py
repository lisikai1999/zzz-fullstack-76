from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database import init_db
from routes.circuits import router as circuits_router
from routes.simulation import router as simulation_router
from routes.custom_components import router as custom_components_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(
    title="Digital Circuit Simulator",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(circuits_router)
app.include_router(simulation_router)
app.include_router(custom_components_router)


@app.get("/api/health")
async def health():
    return {"status": "ok"}
