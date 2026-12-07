import React, { useCallback, useState } from "react";
import { useRouter } from "next/router";

const ManageOrders = () => {
  const router = useRouter();

  const [accessChecked, setAccessChecked] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [selectedDate, setSelectedDate] = useState("");
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [printingOrderId, setPrintingOrderId] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(false);

  const knownOrderIdsRef = React.useRef(null);
  const announcedOrderIdsRef = React.useRef(new Set());
  const pendingAnnouncementCountRef = React.useRef(0);
  const soundEnabledRef = React.useRef(false);

  const refreshIntervalMs = 15000;

  React.useEffect(() => {
    try {
      const userInfo = JSON.parse(localStorage.getItem("userInfo") || "null");
      const allowed = userInfo?.isSeller === true && userInfo?.name?.trim().toLowerCase() === "amr" && Boolean(userInfo?.token);

      setIsAuthorized(allowed);
      if (!allowed) router.replace("/users/login");

    } catch {
      setIsAuthorized(false);
      router.replace("/users/login");
    } finally {
      setAccessChecked(true);
    }
  }, [router]);

  const statusOptions = ["Pending", "Processing", "OutForDelivery", "Delivered"];

  const statusColors = {
    Pending: "#d32f2f",
    Processing: "#fbc02d",
    OutForDelivery: "#2e7d32",
    Delivered: "#1976d2",
  };

  const printOrder = (orderId) => {
    
    setPrintingOrderId(orderId);
    
    // Wait for the print-only receipt to be marked before opening the dialog.
    window.setTimeout(() => window.print(), 100);

  };

  const enableSoundAlerts = () => {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      return;
    }

    soundEnabledRef.current = true;

    setSoundEnabled(true);

    const announcement = new window.SpeechSynthesisUtterance("New order alerts enabled.");

    window.speechSynthesis.speak(announcement);

    for (let index = 0; index < pendingAnnouncementCountRef.current; index += 1) {
      window.speechSynthesis.speak(new window.SpeechSynthesisUtterance("New order"));
    }
    
    pendingAnnouncementCountRef.current = 0;

  };

  React.useEffect(() => {
    
    const finishPrinting = () => setPrintingOrderId(null);
    
    window.addEventListener("afterprint", finishPrinting);
    
    return () => window.removeEventListener("afterprint", finishPrinting);

  }, []);

  React.useEffect(() => {
    
    const now = new Date();
    
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    
    setSelectedDate(today);

  }, []);

  // 🔍 Fetch orders created on the selected date
  const fetchOrdersByDate = useCallback(async (date, { silent = false } = {}) => {
    
    if (!date) return;
    
    if (!silent) setLoading(true);
    
    try {
      const storedUserInfo = JSON.parse(localStorage.getItem("userInfo") || "null");

      const res = await fetch(`/api/orders?date=${date}`, {
        headers: { Authorization: `Bearer ${storedUserInfo?.token || ""}` },
      });

      if (res.status === 401 || res.status === 403) {
        setIsAuthorized(false);
        router.replace("/users/login");
        return;
      }

      if (!res.ok) throw new Error("Failed to fetch orders");

      const data = await res.json();
      
      const currentOrders = Array.isArray(data) ? data : [];
      
      const currentIds = new Set(currentOrders.map((order) => order._id));

      const previousIds = knownOrderIdsRef.current;

      if (previousIds) {
        const newOrders = currentOrders.filter(
          (order) => !previousIds.has(order._id) && !announcedOrderIdsRef.current.has(order._id)
        );

        if (soundEnabledRef.current) {
          newOrders.forEach(() => {
            window.speechSynthesis.speak(new window.SpeechSynthesisUtterance("New order"));
          });
        } else {
          pendingAnnouncementCountRef.current += newOrders.length;
        }
        
        newOrders.forEach((order) => announcedOrderIdsRef.current.add(order._id));

      } else {
        announcedOrderIdsRef.current = new Set(currentIds);
      }

      knownOrderIdsRef.current = currentIds;

      setOrders(currentOrders);

    } catch (error) {
      console.error("❌ Error fetching orders:", error);
      if (!silent) setOrders([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [router]);

  React.useEffect(() => {
    if (!accessChecked || !isAuthorized) return;

    if (!selectedDate) {
      knownOrderIdsRef.current = null;
      announcedOrderIdsRef.current = new Set();
      pendingAnnouncementCountRef.current = 0;
      setOrders([]);
      return;
    }

    knownOrderIdsRef.current = null;
    announcedOrderIdsRef.current = new Set();
    pendingAnnouncementCountRef.current = 0;
    fetchOrdersByDate(selectedDate);
    const intervalId = window.setInterval(
      () => fetchOrdersByDate(selectedDate, { silent: true }),
      refreshIntervalMs
    );

    return () => window.clearInterval(intervalId);
  }, [accessChecked, isAuthorized, selectedDate, fetchOrdersByDate]);

  // 🚚 Update order status
  const handleStatusChange = async (orderId, newStatus) => {
    try {
      const storedUserInfo = JSON.parse(localStorage.getItem("userInfo") || "null");
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${storedUserInfo?.token || ""}`,
        },
        body: JSON.stringify({ orderStatus: newStatus }),
      });

      if (res.ok){
        alert(`Order Updated, orderStatus become: ${newStatus}`);
      } else {
        throw new Error("Failed to update order status");
      };

      // ✅ Update order in state
      setOrders((prev) =>
        prev.map((order) =>
          order._id === orderId ? { ...order, orderStatus: newStatus } : order
        )
      );
    } catch (error) {
      console.error("❌ Error updating order status:", error);
    }
  };

  if (!accessChecked || !isAuthorized) {
    return <p style={{ padding: "20px" }}>Checking access…</p>;
  }

  return (
    <div style={{ padding: "20px" }}>
      <h1>Manage Daily Orders</h1>

      <div
        aria-label="Order status color meanings"
        style={{ display: "flex", flexWrap: "wrap", gap: "12px 20px", marginBottom: "16px" }}
      >
        {statusOptions.map((status) => (
          <span key={status} style={{ color: statusColors[status], fontWeight: 700 }}>
            <span aria-hidden="true">●</span> {status === "OutForDelivery" ? "Out for delivery" : status}
          </span>
        ))}
      </div>

      {/* 📅 Date selector */}
      <div style={{ marginBottom: "20px" }}>
        <label>Select Date: </label>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => {
            const date = e.target.value;
            setSelectedDate(date);
          }}
        />
        <small style={{ marginLeft: "10px" }}>Orders refresh every 15 seconds.</small>
        <button
          type="button"
          onClick={enableSoundAlerts}
          disabled={soundEnabled}
          style={{ marginLeft: "10px" }}
        >
          {soundEnabled ? "Voice alerts enabled" : "Enable voice alerts"}
        </button>
      </div>

      {loading ? (
        <p>Loading orders...</p>
      ) : orders.length === 0 ? (
        <p>No orders found for this date.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {orders.map((order) => (
            <div
              key={order._id}
              className="manage-order-card"
              style={{
                border: "1px solid #ccc",
                borderRadius: "10px",
                padding: "15px",
                boxShadow: "0 2px 5px rgba(0,0,0,0.1)",
              }}
            >
              <h3 style={{ color: statusColors[order.orderStatus] || "#212121" }}>
                📦 Order #{order._id.slice(-6)}
              </h3>
              <p>
                <strong>Name:</strong> {order.name} <br />
                <strong>Email:</strong> {order.email} <br />
                <strong>Mobile:</strong> {order.mobile} <br />
                <strong>Date:</strong>{" "}
                {new Date(order.createdAt).toLocaleString()} <br />
                <strong>Total:</strong> {order.totalPrice} EGP <br />
                <strong>Payment:</strong> {order.paymentStatus} <br />
                <strong>Status:</strong>{" "}
                <span
                  style={{
                    color: statusColors[order.orderStatus] || "#212121",
                    fontWeight: 700,
                  }}
                >
                  {order.orderStatus}
                </span>{" "}
                <select
                  value={order.orderStatus}
                  style={{
                    color: statusColors[order.orderStatus] || "#212121",
                    fontWeight: 700,
                  }}
                  onChange={(e) =>
                    handleStatusChange(order._id, e.target.value)
                  }
                >
                  {statusOptions.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </p>

              {/* 🧾 Order Items */}
              <div>
                <h4>Items:</h4>
                <ul>
                  {order.items.map((item, index) => (
                    <li
                      key={index}
                      style={{
                        listStyleType: "none",
                        marginBottom: "10px",
                        borderBottom: "1px solid #eee",
                        paddingBottom: "10px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center" }}>
                        <img
                          src={item.image}
                          alt={item.name.en}
                          style={{
                            width: "60px",
                            height: "60px",
                            objectFit: "cover",
                            borderRadius: "8px",
                            marginRight: "10px",
                          }}
                        />
                        <div>
                          <p style={{ margin: 0 }}>
                            <strong>{item.name.en}</strong> ({item.name.ar})
                          </p>
                          <p style={{ margin: 0 }}>
                            <strong>{(item.selectedCategories.length > 0) ? item.displayName : ""}  </strong>
                          </p>
                          <p style={{ margin: 0 }}>
                            Qty: {item.quantity} × {item.price} EGP ={" "}
                            {item.quantity * item.price} EGP
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <button type="button" onClick={() => printOrder(order._id)}>
                Print receipt / Save as PDF
              </button>

              <section
                className={`order-receipt ${printingOrderId === order._id ? "is-printing" : ""}`}
                aria-label={`Receipt for order ${order._id.slice(-6)}`}
              >
                <h2>Order #{order._id.slice(-6)}</h2>
                <p>{new Date(order.createdAt).toLocaleString()}</p>
                <p>{order.name} · {order.mobile}</p>
                <hr />
                {order.items.map((item, index) => (
                  <div className="receipt-item" key={index}>
                    <div>{item.name.en}{item.displayName ? ` — ${item.displayName}` : ""}</div>
                    {item.name.ar && <div dir="rtl">{item.name.ar}</div>}
                    <div>{item.quantity} × {item.price} EGP <span>{item.quantity * item.price} EGP</span></div>
                  </div>
                ))}
                <hr />
                <p>Total: <strong>{order.totalPrice} EGP</strong></p>
                <p>Payment: {order.paymentMethod} ({order.paymentStatus})</p>
                <p>Status: {order.orderStatus}</p>
                {order.deliveryMethod === "delivery" && order.address && <p>Address: {order.address}</p>}
              </section>
            </div>
          ))}
        </div>
      )}

      <style jsx global>{`
        .manage-order-card { border: 1px solid #ccc; border-radius: 10px; padding: 15px; box-shadow: 0 2px 5px rgba(0,0,0,0.1); }
        .order-receipt { display: none; }
        @media print {
          @page { size: 80mm auto; margin: 4mm; }
          body * { visibility: hidden !important; }
          .order-receipt.is-printing, .order-receipt.is-printing * { visibility: visible !important; }
          .order-receipt.is-printing { display: block; position: absolute; left: 0; top: 0; width: 72mm; color: #000; background: #fff; font: 12px/1.35 Arial, sans-serif; }
          .order-receipt h2 { font-size: 18px; text-align: center; margin: 0 0 6px; }
          .order-receipt p { margin: 5px 0; }
          .receipt-item { margin: 7px 0; }
          .receipt-item span { float: right; }
        }
      `}</style>
    </div>
  );
};

export default ManageOrders;
