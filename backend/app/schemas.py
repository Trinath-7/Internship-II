from pydantic import BaseModel, Field
from typing import List, Optional

# --- User & Token Schemas ---
class UserBase(BaseModel):
    username: str

class UserCreate(UserBase):
    password: str
    role: Optional[str] = "operator"

class UserResponse(UserBase):
    id: int
    role: str
    is_active: bool

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    username: Optional[str] = None

# --- Camera Schemas ---
class CameraBase(BaseModel):
    name: str
    junction: str
    stream_url: str
    fps: Optional[float] = 30.0
    resolution: Optional[str] = "1920x1080"

class CameraCreate(CameraBase):
    pass

class CameraResponse(CameraBase):
    id: int
    status: str

    class Config:
        from_attributes = True

# --- Coordinate Schema ---
class Point2D(BaseModel):
    x: int
    y: int

# --- Virtual Rule Schemas ---
class VirtualRuleCreate(BaseModel):
    id: str
    type: str
    limit: Optional[int] = 0
    camera_id: int
    p1: Point2D
    p2: Point2D

class VirtualRuleResponse(BaseModel):
    id: str
    type: str
    limit: int
    camera_id: int
    p1_x: int
    p1_y: int
    p2_x: int
    p2_y: int

    class Config:
        from_attributes = True

# --- Violation Schemas ---
class ViolationCreate(BaseModel):
    id: str
    timestamp: Optional[str] = None
    plate: str
    type: str
    value: str
    fine: int

class ViolationResponse(BaseModel):
    id: str
    timestamp: str
    plate: str
    type: str
    value: str
    fine: int
    status: str
    image_url: Optional[str] = None

    class Config:
        from_attributes = True

# --- Accident Schemas ---
class AccidentCreate(BaseModel):
    junction: str
    severity: int
    vehicles: str

class AccidentResponse(BaseModel):
    id: str
    junction: str
    timestamp: str
    severity: int
    vehicles: str
    status: str
    image_url: Optional[str] = None

    class Config:
        from_attributes = True

# --- KPI Dashboard Summary ---
class KPISummary(BaseModel):
    fines: int
    violations: int
    accidents: int

# --- Registration Schemas ---
class RegistrationBase(BaseModel):
    plate: str
    owner: str
    father_name: str
    address: str
    brand: str
    model: str
    vehicle_class: str
    fuel_type: str
    registration_date: str
    insurance_expiry: str
    pollution_status: Optional[str] = "ACTIVE"
    tax_status: Optional[str] = "PAID"

class RegistrationCreate(RegistrationBase):
    id: str

class RegistrationResponse(RegistrationBase):
    id: str

    class Config:
        from_attributes = True

