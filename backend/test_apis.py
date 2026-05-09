import sys
from fastapi.testclient import TestClient
from app.main import app

def test_all():
    client = TestClient(app)
    endpoints = [
        "/api/v1/status",
        "/api/v1/live",
        "/api/v1/ready",
        "/api/v1/market/info/RELIANCE.NS",
        "/api/v1/market/ohlcv/RELIANCE.NS?timeframe=1d",
        "/api/v1/market/watchlist?symbols=RELIANCE.NS,TCS.NS",
        "/api/v1/market/signal/RELIANCE.NS",
        "/api/v1/signals/generate/RELIANCE.NS",
        "/api/v1/news/market?multi_source=false",
    ]
    
    success = 0
    errors = 0
    
    print("Testing APIs...")
    for ep in endpoints:
        try:
            res = client.get(ep)
            if res.status_code == 200:
                print(f"[OK] {ep}")
                success += 1
            else:
                print(f"[FAIL] {ep} - Status: {res.status_code} - Response: {res.text[:200]}")
                errors += 1
        except Exception as e:
            print(f"[ERROR] {ep} - {str(e)}")
            errors += 1
            
    print(f"\nDone. {success} passed, {errors} failed.")

if __name__ == "__main__":
    test_all()
