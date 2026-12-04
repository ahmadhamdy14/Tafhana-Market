import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getOrderById } from "../../services/orderService";
import { HIDE_PRICES } from "../../constants/featureFlags";
import "./OrderSuccess.css";

const STATUS_LABELS = {
  pending: { label: "حجز", color: "#f59e0b" },
  processing: { label: "قيد التجهيز", color: "#3b82f6" },
  shipped: { label: "جاري التوصيل", color: "#8b5cf6" },
  delivered: { label: "تم التوصيل", color: "#22c55e" },
  cancelled: { label: "ألغاء", color: "#ef4444" },
};

const OrderSuccess = () => {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        const data = await getOrderById(id);
        setOrder(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrder();
  }, [id]);

  if (loading) {
    return (
      <div className="success-container">
        <div className="success-loading">جاري تحميل طلبك...</div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="success-container">
        <div className="success-not-found">
          <h2>لم يتم العثور على الطلب 😕</h2>
          <Link to="/store" className="success-back-btn">
            الذهاب للمتجر 🛒
          </Link>
        </div>
      </div>
    );
  }

  const statusInfo = STATUS_LABELS[order.status] || STATUS_LABELS.pending;

  const formatDate = (ts) => {
    if (!ts) return "—";
    const date = ts.toDate ? ts.toDate() : new Date(ts);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="success-container">
      <div className="success-card">
        {/* ✅ Animated checkmark */}
        <div className="success-icon">
          <svg viewBox="0 0 52 52" className="checkmark-svg">
            <circle className="checkmark-circle" cx="26" cy="26" r="25" fill="none" />
            <path className="checkmark-check" fill="none" d="M14 27l8 8 16-16" />
          </svg>
        </div>

        <h1 className="success-title">تم تقديم الطلب! 🎉</h1>
        <p className="success-sub">
          شكراً، <strong>{order.customer?.firstName}</strong>! تم استلام طلبك بنجاح.
        </p>

        {/* 📋 Order Meta */}
        <div className="success-meta">
          <div className="meta-item">
            <span className="meta-label">رقم الطلب</span>
            <span className="meta-value order-id">{order.id}</span>
          </div>
          <div className="meta-item">
            <span className="meta-label">التاريخ</span>
            <span className="meta-value">{formatDate(order.createdAt)}</span>
          </div>
          {order.customer?.shopName && (
            <div className="meta-item">
              <span className="meta-label">اسم المحل</span>
              <span className="meta-value">{order.customer.shopName}</span>
            </div>
          )}
          <div className="meta-item">
            <span className="meta-label">العنوان</span>
            <span className="meta-value">{order.customer?.address || "—"}</span>
          </div>
          <div className="meta-item">
            <span className="meta-label">حالة الطلب</span>
            <span
              className="status-badge"
              style={{ background: `${statusInfo.color}22`, color: statusInfo.color, border: `1px solid ${statusInfo.color}44` }}
            >
              {statusInfo.label}
            </span>
          </div>
        </div>

        {/* 📦 Items */}
        <div className="success-items">
          <h3>🛎️ المنتجات</h3>
          {order.items?.map((item, idx) => {
            const finalPrice = item.price - (item.price * (item.discount || 0)) / 100;
            const itemKey = item.cartItemId || `${item.id}-${idx}`;
            const hasOptions =
              item.selectedOptions &&
              typeof item.selectedOptions === "object" &&
              Object.keys(item.selectedOptions).length > 0;

            return (
              <div className="success-item" key={itemKey}>
                <img src={item.image} alt={item.name} />
                <div className="success-item-info">
                  <span className="success-item-name">{item.name}</span>
                  {hasOptions && (
                    <div className="success-item-options">
                      {Object.entries(item.selectedOptions).map(([g, v]) => {
                        const grp = Array.isArray(item.options) ? item.options.find((o) => o.name === g) : null;
                        const choiceObj = grp?.choices?.find(
                          (c) => (typeof c === "object" && c !== null ? c.name : c) === v
                        );
                        const extra = Number(choiceObj?.price) || 0;
                        return (
                          <span key={g} className="success-option-badge">
                            {g}: <strong>{v}</strong>
                            {!HIDE_PRICES && extra > 0 && (
                              <small style={{ marginRight: "4px", color: "#10b981", fontWeight: "700" }}>
                                (+{extra} ج)
                              </small>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  <span className="success-item-qty">x{item.qty}</span>
                </div>
                {!HIDE_PRICES && (
                  <span className="success-item-price">
                    {(finalPrice * item.qty).toFixed(0)} EGP
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* 💰 Total */}
        {!HIDE_PRICES && (
          <div className="success-total">
            <span>الإجمالي</span>
            <span className="success-total-amount">{order.totalPrice?.toFixed(0)} EGP</span>
          </div>
        )}

        <Link to="/store" className="success-back-btn">
          متابعة التسوق في المتجر 🛍️
        </Link>
      </div>
    </div>
  );
};

export default OrderSuccess;
