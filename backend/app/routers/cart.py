from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.dependencies import get_current_user
from app.models import CartItem, Product, User
from app.schemas import CartAddIn, CartLineOut, CartUpdateIn

router = APIRouter(prefix="/api/cart", tags=["cart"])


def load_cart(db: Session, user_id: int):
    return db.scalars(select(CartItem).options(selectinload(CartItem.product).selectinload(Product.category)).where(CartItem.user_id == user_id).order_by(CartItem.id)).all()


@router.get("", response_model=list[CartLineOut])
def get_cart(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return load_cart(db, user.id)


@router.post("", response_model=list[CartLineOut])
def add_to_cart(payload: CartAddIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    product = db.get(Product, payload.product_id)
    if product is None or not product.active:
        raise HTTPException(status_code=404, detail="Product not found")
    if product.stock < payload.quantity:
        raise HTTPException(status_code=409, detail="Not enough stock")
    item = db.scalar(select(CartItem).where(CartItem.user_id == user.id, CartItem.product_id == product.id))
    if item:
        if item.quantity + payload.quantity > product.stock:
            raise HTTPException(status_code=409, detail="Requested quantity exceeds available stock")
        item.quantity += payload.quantity
    else:
        db.add(CartItem(user_id=user.id, product_id=product.id, quantity=payload.quantity))
    db.commit()
    return load_cart(db, user.id)


@router.patch("/{item_id}", response_model=list[CartLineOut])
def update_cart(item_id: int, payload: CartUpdateIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = db.scalar(select(CartItem).options(selectinload(CartItem.product)).where(CartItem.id == item_id, CartItem.user_id == user.id))
    if item is None:
        raise HTTPException(status_code=404, detail="Cart line not found")
    if payload.quantity > item.product.stock:
        raise HTTPException(status_code=409, detail="Requested quantity exceeds available stock")
    item.quantity = payload.quantity
    db.commit()
    return load_cart(db, user.id)


@router.delete("/{item_id}", status_code=204)
def remove_from_cart(item_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = db.scalar(select(CartItem).where(CartItem.id == item_id, CartItem.user_id == user.id))
    if item is None:
        raise HTTPException(status_code=404, detail="Cart line not found")
    db.delete(item)
    db.commit()

