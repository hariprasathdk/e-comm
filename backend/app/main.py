import time
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text
from sqlalchemy.exc import OperationalError

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models import Category, Product, User
from app.routers import auth, cart, catalog, orders
from app.security import hash_password


def initialize_database():
    for attempt in range(30):
        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1"))
            break
        except OperationalError:
            if attempt == 29:
                raise
            time.sleep(2)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        if not db.scalar(select(User).where(User.email == settings.admin_email.lower())):
            db.add(User(email=settings.admin_email.lower(), full_name="Store Admin", password_hash=hash_password(settings.admin_password), is_admin=True))
        if not db.scalar(select(Category)):
            electronics = Category(name="Electronics", slug="electronics", description="Everyday technology")
            home = Category(name="Home & Living", slug="home-living", description="Thoughtful finds for your home")
            db.add_all([electronics, home])
            db.flush()
            db.add_all([
                Product(category_id=electronics.id, name="Studio Headphones", slug="studio-headphones", description="Comfortable wireless headphones with rich, balanced sound.", price=Decimal("79.00"), image_url="https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1000&q=85", stock=25),
                Product(category_id=electronics.id, name="Everyday Smartwatch", slug="everyday-smartwatch", description="A clean, capable companion for daily movement and notifications.", price=Decimal("129.00"), image_url="https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1000&q=85", stock=18),
                Product(category_id=home.id, name="Ceramic Table Lamp", slug="ceramic-table-lamp", description="A warm, soft-glow accent for a bedside or reading corner.", price=Decimal("54.50"), image_url="https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=1000&q=85", stock=14),
                Product(category_id=home.id, name="Canvas Day Tote", slug="canvas-day-tote", description="A sturdy everyday tote with room for work, errands, and weekends.", price=Decimal("32.00"), image_url="https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1000&q=85", stock=40),
            ])
        db.commit()


from decimal import Decimal


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_database()
    yield


app = FastAPI(title=settings.app_name, version="1.0.0", description="ShopStack e-commerce REST API", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.allowed_origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.include_router(auth.router)
app.include_router(catalog.router)
app.include_router(cart.router)
app.include_router(orders.router)


@app.get("/health", tags=["operations"])
def health():
    return {"status": "ok"}

