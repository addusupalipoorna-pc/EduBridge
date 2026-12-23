from __future__ import annotations

from typing import Any, Dict, List, Optional

import numpy as np


def _sigmoid(x: np.ndarray) -> np.ndarray:
    x_clip = np.clip(x, -20.0, 20.0)
    return 1.0 / (1.0 + np.exp(-x_clip))


class LSTMRetentionRegressor:
    """
    Lightweight operational LSTM neural network regressor (pure NumPy) for
    modelling sequential study/revision feature histories without heavy binary bloat.
    Supports BOTH genuine variable-length chronological multi-session topic sequences
    (`fit_sequences` / `predict_sequences`) and tabular cold-start expansion
    (`fit` / `predict`) when historical sequence logs are unavailable.
    """

    def __init__(self, input_dim: int = 8, hidden_dim: int = 12, lr: float = 0.02, epochs: int = 60, seed: int = 42):
        self.input_dim = input_dim
        self.hidden_dim = hidden_dim
        self.lr = lr
        self.epochs = epochs
        self.seed = seed
        self.is_fitted = False
        self.sequence_source = "cold_start_tabular_expansion"

        rng = np.random.default_rng(seed)
        concat_dim = input_dim + hidden_dim
        scale = 0.15
        # Combined gate weights: [forget, input, cell_cand, output]
        self.W = rng.normal(0.0, scale, size=(concat_dim, 4 * hidden_dim))
        self.b = np.zeros(4 * hidden_dim)
        # Positive forget-gate bias initialization (standard LSTM practice)
        self.b[:hidden_dim] = 1.0

        self.W_out = rng.normal(0.0, scale, size=(hidden_dim, 1))
        self.b_out = np.array([65.0], dtype=float)
        self.feat_mean = np.zeros(input_dim)
        self.feat_std = np.ones(input_dim)
        self.loss_history: List[float] = []

    def _to_sequence(self, X_norm: np.ndarray) -> np.ndarray:
        """
        Expands normalized tabular feature vector [days, revs, quiz, prev_perf, diff, dur, conf, freq]
        into a 3-step temporal sequence representing:
          t=0: initial study snapshot (0 elapsed days, prior performance)
          t=1: mid-interval decay snapshot
          t=2: current evaluation snapshot
        Shape: (N, 3, input_dim)
        """
        n = X_norm.shape[0]
        seq = np.zeros((n, 3, self.input_dim), dtype=float)
        seq[:, 0, :] = X_norm
        seq[:, 0, 0] = -1.0  # early elapsed time
        seq[:, 0, 2] = X_norm[:, 3]  # previous performance
        seq[:, 1, :] = X_norm * 0.5
        seq[:, 2, :] = X_norm
        return seq

    def _forward_sample(self, x_seq: np.ndarray) -> tuple[float, Dict[str, Any]]:
        H = self.hidden_dim
        h = np.zeros(H)
        c = np.zeros(H)
        caches = []
        for t in range(x_seq.shape[0]):
            z = np.concatenate([x_seq[t], h])
            gates = z @ self.W + self.b
            f = _sigmoid(gates[:H])
            i = _sigmoid(gates[H : 2 * H])
            g = np.tanh(gates[2 * H : 3 * H])
            o = _sigmoid(gates[3 * H :])
            c_next = f * c + i * g
            h_next = o * np.tanh(c_next)
            caches.append((z, f, i, g, o, c, c_next, h_next))
            h, c = h_next, c_next
        pred = float((h @ self.W_out + self.b_out)[0])
        return pred, {"caches": caches, "h_last": h}

    def _train_sequence_list(self, norm_sequences: List[np.ndarray], y_arr: np.ndarray) -> None:
        H = self.hidden_dim
        n = len(norm_sequences)
        self.b_out = np.array([float(np.mean(y_arr))], dtype=float)
        self.loss_history = []
        rng = np.random.default_rng(self.seed)

        for _ in range(self.epochs):
            idx = rng.permutation(n)
            total_sq = 0.0
            for k in idx:
                seq = norm_sequences[k]
                if seq.shape[0] == 0:
                    continue
                pred, ctx = self._forward_sample(seq)
                err = pred - y_arr[k]
                total_sq += err * err

                d_pred = np.clip(2.0 * err / 100.0, -2.0, 2.0)
                dW_out = np.outer(ctx["h_last"], [d_pred])
                db_out = np.array([d_pred])
                dh = (self.W_out[:, 0] * d_pred)

                dW = np.zeros_like(self.W)
                db = np.zeros_like(self.b)
                dc_next = np.zeros(H)
                for z, f, i, g, o, c_prev, c_cur, _ in reversed(ctx["caches"]):
                    tanh_c = np.tanh(c_cur)
                    do = dh * tanh_c
                    dc = dh * o * (1.0 - tanh_c * tanh_c) + dc_next
                    df = dc * c_prev
                    di = dc * g
                    dg = dc * i
                    dc_next = dc * f

                    df_raw = df * f * (1.0 - f)
                    di_raw = di * i * (1.0 - i)
                    dg_raw = dg * (1.0 - g * g)
                    do_raw = do * o * (1.0 - o)
                    dgates = np.concatenate([df_raw, di_raw, dg_raw, do_raw])
                    dW += np.outer(z, dgates)
                    db += dgates
                    dh = (self.W[self.input_dim :, :] @ dgates)

                self.W -= self.lr * np.clip(dW, -1.0, 1.0)
                self.b -= self.lr * np.clip(db, -1.0, 1.0)
                self.W_out -= self.lr * np.clip(dW_out, -2.0, 2.0)
                self.b_out -= self.lr * np.clip(db_out, -2.0, 2.0)

            self.loss_history.append(round(float(total_sq / max(1, n)), 3))

        self.is_fitted = True

    def fit(self, X: np.ndarray, y: np.ndarray) -> "LSTMRetentionRegressor":
        X_arr = np.asarray(X, dtype=float)
        y_arr = np.asarray(y, dtype=float).reshape(-1)
        if len(X_arr) == 0:
            return self

        self.feat_mean = np.mean(X_arr, axis=0)
        self.feat_std = np.where(np.std(X_arr, axis=0) < 1e-6, 1.0, np.std(X_arr, axis=0))
        X_norm = (X_arr - self.feat_mean) / self.feat_std
        seqs = self._to_sequence(X_norm)
        self.sequence_source = "cold_start_tabular_expansion"
        self._train_sequence_list([seqs[k] for k in range(len(seqs))], y_arr)
        return self

    def fit_sequences(self, sequences: List[np.ndarray], y: np.ndarray) -> "LSTMRetentionRegressor":
        valid_seqs: List[np.ndarray] = []
        valid_y: List[float] = []
        y_arr = np.asarray(y, dtype=float).reshape(-1)
        for s, target in zip(sequences, y_arr):
            arr = np.asarray(s, dtype=float)
            if arr.ndim == 2 and arr.shape[0] >= 1 and arr.shape[1] == self.input_dim:
                # Mask/drop padded all-zero rows if caller passed zero-padded sequences
                non_pad = arr[~np.all(np.isclose(arr, 0.0), axis=1)]
                if len(non_pad) >= 1:
                    valid_seqs.append(non_pad)
                    valid_y.append(float(target))
        if not valid_seqs:
            return self

        stacked = np.vstack(valid_seqs)
        self.feat_mean = np.mean(stacked, axis=0)
        self.feat_std = np.where(np.std(stacked, axis=0) < 1e-6, 1.0, np.std(stacked, axis=0))
        norm_seqs = [(s - self.feat_mean) / self.feat_std for s in valid_seqs]
        self.sequence_source = "genuine_chronological_sequences"
        self._train_sequence_list(norm_seqs, np.array(valid_y, dtype=float))
        return self

    def predict(self, X: np.ndarray) -> np.ndarray:
        X_arr = np.asarray(X, dtype=float)
        if not self.is_fitted:
            return np.full(len(X_arr), 65.0)
        X_norm = (X_arr - self.feat_mean) / self.feat_std
        seqs = self._to_sequence(X_norm)
        preds = [self._forward_sample(seqs[k])[0] for k in range(len(seqs))]
        return np.clip(np.array(preds, dtype=float), 2.0, 99.5)

    def predict_sequences(self, sequences: List[np.ndarray], fallback_X: Optional[np.ndarray] = None) -> np.ndarray:
        if not self.is_fitted:
            return np.full(len(sequences), 65.0)
        preds = []
        for idx, s in enumerate(sequences):
            arr = np.asarray(s, dtype=float) if s is not None else np.empty((0, self.input_dim))
            if arr.ndim == 2 and arr.shape[0] >= 1 and arr.shape[1] == self.input_dim:
                non_pad = arr[~np.all(np.isclose(arr, 0.0), axis=1)]
                if len(non_pad) >= 1:
                    norm_s = (non_pad - self.feat_mean) / self.feat_std
                    preds.append(self._forward_sample(norm_s)[0])
                    continue
            if fallback_X is not None and idx < len(fallback_X):
                x_norm = (fallback_X[idx : idx + 1] - self.feat_mean) / self.feat_std
                seq = self._to_sequence(x_norm)[0]
                preds.append(self._forward_sample(seq)[0])
            else:
                preds.append(float(self.b_out[0]))
        return np.clip(np.array(preds, dtype=float), 2.0, 99.5)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "type": "LSTMRetentionRegressor",
            "input_dim": self.input_dim,
            "hidden_dim": self.hidden_dim,
            "lr": self.lr,
            "epochs": self.epochs,
            "seed": self.seed,
            "is_fitted": self.is_fitted,
            "sequence_source": self.sequence_source,
            "W": self.W.tolist(),
            "b": self.b.tolist(),
            "W_out": self.W_out.tolist(),
            "b_out": self.b_out.tolist(),
            "feat_mean": self.feat_mean.tolist(),
            "feat_std": self.feat_std.tolist(),
            "loss_history": self.loss_history,
        }

    @classmethod
    def from_dict(cls, payload: Dict[str, Any]) -> "LSTMRetentionRegressor":
        obj = cls(
            input_dim=int(payload["input_dim"]),
            hidden_dim=int(payload["hidden_dim"]),
            lr=float(payload.get("lr", 0.02)),
            epochs=int(payload.get("epochs", 45)),
            seed=int(payload.get("seed", 42)),
        )
        obj.is_fitted = bool(payload.get("is_fitted", True))
        obj.sequence_source = str(payload.get("sequence_source", "cold_start_tabular_expansion"))
        obj.W = np.asarray(payload["W"], dtype=float)
        obj.b = np.asarray(payload["b"], dtype=float)
        obj.W_out = np.asarray(payload["W_out"], dtype=float)
        obj.b_out = np.asarray(payload["b_out"], dtype=float)
        obj.feat_mean = np.asarray(payload["feat_mean"], dtype=float)
        obj.feat_std = np.asarray(payload["feat_std"], dtype=float)
        obj.loss_history = list(payload.get("loss_history", []))
        return obj
