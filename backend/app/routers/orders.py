from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.models import CartItem, Order, OrderItem, Product, User
from app.schemas import OrderOut, OrderStatusIn, ShippingIn

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.post("", response_model=OrderOut, status_code=201)
def checkout(payload: ShippingIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    cart = db.scalars(select(CartItem).options(selectinload(CartItem.product)).where(CartItem.user_id == user.id).with_for_update()).all()
    if not cart:
        raise HTTPException(status_code=400, detail="Your cart is empty")
    total = Decimal("0.00")
    # Lock inventory rows in a stable order so two simultaneous checkouts cannot oversell stock.
    locked_products = {}
    for line in sorted(cart, key=lambda row: row.product_id):
        product = db.scalar(select(Product).where(Product.id == line.product_id).with_for_update())
        if product is None or not product.active or line.quantity > product.stock:
            name = line.product.name if line.product else "a product"
            raise HTTPException(status_code=409, detail=f"Stock changed for {name}. Update your cart and try again.")
        locked_products[product.id] = product
        total += product.price * line.quantity
    order = Order(user_id=user.id, total=total, **payload.model_dump())
    db.add(order)
    db.flush()
    for line in cart:
        product = locked_products[line.product_id]
        product.stock -= line.quantity
        order.items.append(OrderItem(product_id=product.id, product_name=product.name, unit_price=product.price, quantity=line.quantity))
        db.delete(line)
    db.commit()
    return db.scalar(select(Order).options(selectinload(Order.items)).where(Order.id == order.id))


@router.get("", response_model=list[OrderOut])
def my_orders(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.scalars(select(Order).options(selectinload(Order.items)).where(Order.user_id == user.id).order_by(Order.created_at.desc())).all()


@router.get("/admin", response_model=list[OrderOut])
def all_orders(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    return db.scalars(select(Order).options(selectinload(Order.items)).order_by(Order.created_at.desc())).all()


@router.patch("/{order_id}/status", response_model=OrderOut)
def update_status(order_id: int, payload: OrderStatusIn, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    order = db.scalar(select(Order).options(selectinload(Order.items)).where(Order.id == order_id))
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status == "cancelled" and payload.status != "cancelled":
        raise HTTPException(status_code=409, detail="A cancelled order cannot be reopened")
    if payload.status == "cancelled" and order.status != "cancelled":
        for line in order.items:
            if line.product_id is not None:
                product = db.scalar(select(Product).where(Product.id == line.product_id).with_for_update())
                if product is not None:
                    product.stock += line.quantity
    order.status = payload.status
    db.commit()
    return order

