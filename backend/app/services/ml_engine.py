import pandas as pd
import numpy as np
import xgboost as xgb
import torch
import torch.nn as nn
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import train_test_split
import shap

# --- XGBoost Signal Classifier ---
class XGBoostSignalClassifier:
    def __init__(self, model_path=None):
        self.model = xgb.XGBClassifier(
            n_estimators=100,
            learning_rate=0.1,
            max_depth=5,
            objective='multi:softprob',
            eval_metric='mlogloss'
        )
        self.scaler = StandardScaler()
        self.features = ['RSI_14', 'MACD_12_26_9', 'MACDs_12_26_9', 'MACDh_12_26_9', 
                         'BBL_5_2.0', 'BBM_5_2.0', 'BBU_5_2.0', 'ATRr_14', 'VWAP_D', 'OBV']
        self.is_trained = False
        
        if model_path:
            self.load_model(model_path)

    def prepare_features(self, df: pd.DataFrame):
        """Prepare and scale features from technical analysis dataframe"""
        df_clean = df.dropna(subset=self.features).copy()
        X = df_clean[self.features].values
        
        if self.is_trained:
            X_scaled = self.scaler.transform(X)
        else:
            X_scaled = self.scaler.fit_transform(X)
            
        return X_scaled, df_clean
        
    def train(self, df: pd.DataFrame, target_col='Target'):
        """Train the XGBoost model on historical data with a target (0=SELL, 1=HOLD, 2=BUY)"""
        if target_col not in df.columns:
            raise ValueError(f"Target column '{target_col}' not found in dataframe")
            
        X, df_clean = self.prepare_features(df)
        y = df_clean[target_col].values
        
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
        
        print("Training XGBoost Classifier...")
        self.model.fit(X_train, y_train, eval_set=[(X_test, y_test)], verbose=False)
        self.is_trained = True
        print("XGBoost Training Complete.")
        
    def predict(self, df: pd.DataFrame):
        """Predict signals for recent data"""
        if not self.is_trained:
            # Fallback to random/dummy prediction if not trained for testing
            return {"signal": "HOLD", "confidence": 0.5, "explanation": {}}
            
        X, df_clean = self.prepare_features(df)
        if len(X) == 0:
            return {"signal": "HOLD", "confidence": 0.5, "explanation": {}}
            
        # Get the latest row
        latest_X = X[-1:]
        
        # Predict probabilities
        probs = self.model.predict_proba(latest_X)[0]
        class_idx = np.argmax(probs)
        confidence = float(probs[class_idx])
        
        signal_map = {0: "SELL", 1: "HOLD", 2: "BUY"}
        signal = signal_map.get(class_idx, "HOLD")
        
        # Generate SHAP explanation
        explainer = shap.TreeExplainer(self.model)
        shap_values = explainer.shap_values(latest_X)
        
        # Extract top feature contributions for the predicted class
        class_shap_values = shap_values[class_idx] if len(shap_values.shape) > 2 else shap_values[class_idx][0]
        
        feature_importance = {}
        for i, feature in enumerate(self.features):
            feature_importance[feature] = float(class_shap_values[i])
            
        # Sort by absolute importance
        top_features = sorted(feature_importance.items(), key=lambda x: abs(x[1]), reverse=True)[:3]
        explanation = {k: v for k, v in top_features}
        
        return {
            "signal": signal,
            "confidence": confidence,
            "explanation": explanation
        }
        
    def save_model(self, path):
        self.model.save_model(path)
        
    def load_model(self, path):
        self.model.load_model(path)
        self.is_trained = True


# --- LSTM Trend Forecaster ---
class TrendLSTM(nn.Module):
    def __init__(self, input_size, hidden_size=64, num_layers=2, output_size=1):
        super(TrendLSTM, self).__init__()
        self.hidden_size = hidden_size
        self.num_layers = num_layers
        self.lstm = nn.LSTM(input_size, hidden_size, num_layers, batch_first=True, dropout=0.2)
        self.fc = nn.Linear(hidden_size, output_size)
        
    def forward(self, x):
        h0 = torch.zeros(self.num_layers, x.size(0), self.hidden_size).to(x.device)
        c0 = torch.zeros(self.num_layers, x.size(0), self.hidden_size).to(x.device)
        out, _ = self.lstm(x, (h0, c0))
        out = self.fc(out[:, -1, :])  # Take the last time step
        return out

class LSTMTrendForecaster:
    def __init__(self, sequence_length=10):
        self.sequence_length = sequence_length
        self.features = ['open', 'high', 'low', 'close', 'volume', 'RSI_14']
        self.model = TrendLSTM(input_size=len(self.features))
        self.scaler = StandardScaler()
        self.is_trained = False
        
    def create_sequences(self, data):
        xs = []
        for i in range(len(data) - self.sequence_length):
            x = data[i:(i + self.sequence_length)]
            xs.append(x)
        return np.array(xs)
        
    def predict_trend(self, df: pd.DataFrame):
        """Predict the next closing price or trend direction"""
        if not self.is_trained:
            return {"forecast_direction": "NEUTRAL", "expected_change_pct": 0.0}
            
        if len(df) < self.sequence_length:
            return {"forecast_direction": "NEUTRAL", "expected_change_pct": 0.0}
            
        # Get required columns, handle missing
        cols = [c for c in self.features if c in df.columns]
        if len(cols) != len(self.features):
            return {"forecast_direction": "NEUTRAL", "expected_change_pct": 0.0}
            
        data = df[cols].values[-self.sequence_length:]
        data_scaled = self.scaler.transform(data)
        
        x_tensor = torch.tensor(data_scaled, dtype=torch.float32).unsqueeze(0)
        
        self.model.eval()
        with torch.no_grad():
            prediction_scaled = self.model(x_tensor).item()
            
        # Dummy unscaling for demonstration (assuming output is percentage change)
        # In a real scenario, you'd carefully unscale target
        predicted_pct_change = prediction_scaled * 100 
        
        direction = "UP" if predicted_pct_change > 0 else "DOWN"
        if abs(predicted_pct_change) < 0.5:
            direction = "NEUTRAL"
            
        return {
            "forecast_direction": direction,
            "expected_change_pct": round(predicted_pct_change, 2)
        }

# --- Main Engine Interface ---
class AISignalEngine:
    def __init__(self):
        self.xgb_classifier = XGBoostSignalClassifier()
        self.lstm_forecaster = LSTMTrendForecaster()
        
    def analyze(self, symbol: str, df: pd.DataFrame):
        """Analyze a dataframe and return composite AI signals"""
        
        xgb_result = self.xgb_classifier.predict(df)
        lstm_result = self.lstm_forecaster.predict_trend(df)
        
        # Combine signals
        # If XGBoost says BUY and LSTM says UP, confidence increases
        final_signal = xgb_result['signal']
        confidence = xgb_result['confidence']
        
        if final_signal == "BUY" and lstm_result['forecast_direction'] == "UP":
            confidence = min(0.99, confidence + 0.1)
        elif final_signal == "SELL" and lstm_result['forecast_direction'] == "DOWN":
            confidence = min(0.99, confidence + 0.1)
        elif final_signal != "HOLD" and lstm_result['forecast_direction'] != "NEUTRAL":
            # Conflicting signals, reduce confidence
            confidence = max(0.1, confidence - 0.2)
            
        return {
            "symbol": symbol,
            "timestamp": pd.Timestamp.now().isoformat(),
            "signal": final_signal,
            "confidence": round(confidence, 2),
            "forecast": lstm_result,
            "explainability": xgb_result['explanation']
        }

engine = AISignalEngine()
