from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.dependencies import require_admin
from app.models import Category, Product, User
from app.schemas import CategoryIn, CategoryOut, ProductIn, ProductOut

router = APIRouter(prefix="/api", tags=["catalog"])


@router.get("/categories", response_model=list[CategoryOut])
def categories(db: Session = Depends(get_db)):
    return db.scalars(select(Category).order_by(Category.name)).all()


@router.post("/categories", response_model=CategoryOut, status_code=201)
def create_category(payload: CategoryIn, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    category = Category(**payload.model_dump())
    db.add(category)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=409, detail="Category name or slug already exists")
    db.refresh(category)
    return category


@router.put("/categories/{category_id}", response_model=CategoryOut)
def update_category(category_id: int, payload: CategoryIn, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    for key, value in payload.model_dump().items():
        setattr(category, key, value)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=409, detail="Category name or slug already exists")
    db.refresh(category)
    return category


@router.delete("/categories/{category_id}", status_code=204)
def delete_category(category_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    db.delete(category)
    db.commit()


@router.get("/products", response_model=list[ProductOut])
def products(q: str | None = Query(default=None, max_length=100), category_id: int | None = None, skip: int = Query(0, ge=0), limit: int = Query(24, ge=1, le=100), db: Session = Depends(get_db)):
    stmt = select(Product).options(selectinload(Product.category)).where(Product.active.is_(True))
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(or_(Product.name.ilike(pattern), Product.description.ilike(pattern)))
    if category_id:
        stmt = stmt.where(Product.category_id == category_id)
    return db.scalars(stmt.order_by(Product.created_at.desc()).offset(skip).limit(limit)).all()


@router.get("/products/{slug}", response_model=ProductOut)
def product_detail(slug: str, db: Session = Depends(get_db)):
    item = db.scalar(select(Product).options(selectinload(Product.category)).where(Product.slug == slug, Product.active.is_(True)))
    if item is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return item


@router.get("/admin/products", response_model=list[ProductOut])
def admin_products(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    return db.scalars(select(Product).options(selectinload(Product.category)).order_by(Product.name)).all()


@router.post("/admin/products", response_model=ProductOut, status_code=201)
def create_product(payload: ProductIn, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    item = Product(**payload.model_dump())
    db.add(item)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=409, detail="Product slug already exists or category is invalid")
    return db.scalar(select(Product).options(selectinload(Product.category)).where(Product.id == item.id))


@router.put("/admin/products/{product_id}", response_model=ProductOut)
def update_product(product_id: int, payload: ProductIn, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    item = db.get(Product, product_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Product not found")
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=409, detail="Product slug already exists or category is invalid")
    return db.scalar(select(Product).options(selectinload(Product.category)).where(Product.id == item.id))


@router.delete("/admin/products/{product_id}", status_code=204)
def delete_product(product_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    item = db.get(Product, product_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Product not found")
    item.active = False
    db.commit()

