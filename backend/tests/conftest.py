import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.api.swarm import get_session_factory
from app.database import Base, create_db_engine, get_db
from app.main import create_app
from app.services.demo_seed import seed_demo_data


@pytest.fixture()
def test_db_session_factory(tmp_path):
    db_file = tmp_path / "test_resqnet.db"
    db_url = f"sqlite:///{db_file}"
    test_engine = create_db_engine(db_url)
    TestingSessionLocal = sessionmaker(
        autocommit=False, autoflush=False, bind=test_engine, future=True
    )
    Base.metadata.create_all(bind=test_engine)

    with TestingSessionLocal() as db:
        seed_demo_data(db)

    yield TestingSessionLocal
    test_engine.dispose()


@pytest.fixture()
def client(test_db_session_factory):
    app = create_app()

    def override_get_db():
        db = test_db_session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_session_factory] = lambda: test_db_session_factory
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
