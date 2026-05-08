try:
    from app.main import app
    print("OK: app imported successfully")
    print(f"Routes: {[r.path for r in app.routes]}")
except Exception as e:
    print(f"ERROR: {e}")
    import traceback
    traceback.print_exc()
