from pydantic import BaseModel


class Order(BaseModel):
    sku: str
    amount: int
