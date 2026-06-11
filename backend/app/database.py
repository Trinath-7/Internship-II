from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os

# MySQL/SQLite database connection URL (defaulting to the local MySQL database 'internship')
DATABASE_URL = os.getenv("DATABASE_URL", "mysql+pymysql://root@localhost:3306/internship")


# Create SQLAlchemy engine
engine_args = {}
if "sqlite" in DATABASE_URL:
    engine_args["connect_args"] = {"check_same_thread": False}
elif "mysql" in DATABASE_URL:
    engine_args["pool_recycle"] = 3600
    engine_args["pool_pre_ping"] = True

try:
    engine = create_engine(DATABASE_URL, **engine_args)
    # Test connection
    with engine.connect() as conn:
        pass
except Exception as e:
    print(f"Database connection to {DATABASE_URL} failed: {e}. Falling back to SQLite.")
    DATABASE_URL = "sqlite:///./trafficvision.db"
    engine_args = {"connect_args": {"check_same_thread": False}}
    engine = create_engine(DATABASE_URL, **engine_args)


# SessionLocal class for database sessions
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Base class for SQLAlchemy ORM models
Base = declarative_base()

# Dependency to get db session in FastAPI endpoints
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# Enterprise MongoDB placeholder configuration
# For MongoDB integration, users can set MONGO_URI in their environment variables.
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/traffivision")
def get_mongodb_client():
    """
    Returns a connected PyMongo client.
    Used for storing high-frequency AI inference metadata and OCR logs.
    """
    try:
        from pymongo import MongoClient
        client = MongoClient(MONGO_URI)
        return client.get_database()
    except Exception as e:
        print(f"MongoDB connection not available: {e}. Falling back to SQLite.")
        return None
