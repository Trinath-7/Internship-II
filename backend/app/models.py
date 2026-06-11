from sqlalchemy import Column, Integer, String, Float, Boolean, ForeignKey, JSON
from sqlalchemy.orm import relationship
from .database import Base
import datetime

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(100), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(50), default="operator")  # "operator", "admin"
    is_active = Column(Boolean, default=True)

class Camera(Base):
    __tablename__ = "cameras"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    junction = Column(String(150), nullable=False)
    stream_url = Column(String(255), nullable=False)
    status = Column(String(50), default="ACTIVE")  # "ACTIVE", "INACTIVE", "ERROR"
    fps = Column(Float, default=30.0)
    resolution = Column(String(50), default="1920x1080")

    rules = relationship("VirtualRule", back_populates="camera")

class Violation(Base):
    __tablename__ = "violations"

    id = Column(String(50), primary_key=True, index=True)  # e.g. "CH-94820"
    timestamp = Column(String(50), nullable=False)
    plate = Column(String(50), index=True, nullable=False)
    type = Column(String(50), nullable=False)  # "speeding", "redlight", "nohelmet", "wrongway"
    value = Column(String(50), nullable=False)  # e.g. "84 km/h" or "No Helmet"
    fine = Column(Integer, nullable=False)
    status = Column(String(50), default="PENDING")  # "PENDING", "APPROVED", "PAID"
    image_url = Column(String(255), nullable=True)

class Accident(Base):
    __tablename__ = "accidents"

    id = Column(String(50), primary_key=True, index=True)  # e.g. "ACC-01"
    junction = Column(String(150), nullable=False)
    timestamp = Column(String(50), nullable=False)
    severity = Column(Integer, nullable=False)  # 0-100 percentage
    vehicles = Column(String(150), nullable=False)  # e.g. "Sedan VS SUV"
    status = Column(String(50), default="PENDING OPERATOR")  # "PENDING OPERATOR", "DISPATCHED & ACTIVE", "RESOLVED"
    image_url = Column(String(255), nullable=True)

class VirtualRule(Base):
    __tablename__ = "virtual_rules"

    id = Column(String(50), primary_key=True, index=True)  # e.g. "R1"
    type = Column(String(50), nullable=False)  # "speed", "redlight", "wrongway"
    limit = Column(Integer, default=0)
    camera_id = Column(Integer, ForeignKey("cameras.id"))
    
    # Coordinates of the drawn gate line
    p1_x = Column(Integer, nullable=False)
    p1_y = Column(Integer, nullable=False)
    p2_x = Column(Integer, nullable=False)
    p2_y = Column(Integer, nullable=False)

    camera = relationship("Camera", back_populates="rules")

class Registration(Base):
    __tablename__ = "registrations"

    id = Column(String(50), primary_key=True, index=True)  # e.g. "TS-4029-45"
    plate = Column(String(50), unique=True, index=True, nullable=False)
    owner = Column(String(100), nullable=False)
    father_name = Column(String(100), nullable=False)
    address = Column(String(255), nullable=False)
    brand = Column(String(100), nullable=False)
    model = Column(String(100), nullable=False)
    vehicle_class = Column(String(100), nullable=False)
    fuel_type = Column(String(50), nullable=False)
    registration_date = Column(String(50), nullable=False)
    insurance_expiry = Column(String(50), nullable=False)
    pollution_status = Column(String(50), default="ACTIVE")
    tax_status = Column(String(50), default="PAID")

