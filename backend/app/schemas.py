from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, EmailStr, Field, HttpUrl


class RegisterIn(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    is_admin: bool
    model_config = ConfigDict(from_attributes=True)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class CategoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    slug: str = Field(min_length=2, max_length=120, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    description: str | None = Field(default=None, max_length=2000)


class CategoryOut(CategoryIn):
    id: int
    model_config = ConfigDict(from_attributes=True)


class ProductIn(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    slug: str = Field(min_length=2, max_length=200, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    description: str = Field(default="", max_length=10000)
    price: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    image_url: str = Field(default="", max_length=1000)
    stock: int = Field(ge=0)
    category_id: int | None = None
    active: bool = True


class ProductOut(ProductIn):
    id: int
    category: CategoryOut | None = None
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class CartAddIn(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=99)


class CartUpdateIn(BaseModel):
    quantity: int = Field(ge=1, le=99)


class CartLineOut(BaseModel):
    id: int
    product_id: int
    quantity: int
    product: ProductOut
    model_config = ConfigDict(from_attributes=True)


class ShippingIn(BaseModel):
    shipping_name: str = Field(min_length=2, max_length=120)
    shipping_address: str = Field(min_length=5, max_length=300)
    shipping_city: str = Field(min_length=2, max_length=100)
    shipping_postal_code: str = Field(min_length=2, max_length=30)
    shipping_country: str = Field(min_length=2, max_length=100)


class OrderItemOut(BaseModel):
    id: int
    product_id: int | None
    product_name: str
    unit_price: Decimal
    quantity: int
    model_config = ConfigDict(from_attributes=True)


class OrderOut(BaseModel):
    id: int
    user_id: int
    status: str
    total: Decimal
    shipping_name: str
    shipping_address: str
    shipping_city: str
    shipping_postal_code: str
    shipping_country: str
    created_at: datetime
    items: list[OrderItemOut]
    model_config = ConfigDict(from_attributes=True)


class OrderStatusIn(BaseModel):
    status: str = Field(pattern=r"^(pending|processing|shipped|delivered|cancelled)$")

