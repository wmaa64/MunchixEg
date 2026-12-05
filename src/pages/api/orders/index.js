import connectDB from '../../../../lib/db';
import { getOrders, getOrdersByDate, getOrdersByDateAndEmail, createOrder } from '../../../../controllers/orderController';
import authorizeOrderManager from '../../../../utils/authorizeOrderManager';

export default async (req, res) => {
  console.log("📩 Incoming API request:", req.method);

  await connectDB();

  if (req.method === 'GET') {
    try {
      const { date, email } = req.query;

      // Customer order history remains available by email; management lists require seller access.
      if (!(date && email) && !(await authorizeOrderManager(req, res))) return;

      let orders;

      if (date && email) {
        orders = await getOrdersByDateAndEmail(date, email);
      } else if (date) {
        orders = await getOrdersByDate(date);
      } else {
        orders = await getOrders();
      }

      res.status(200).json(orders);
    } catch (error) {
      console.error("❌ Error creating order:", error);
      res.status(500).json({ message: 'Failed to fetch orders', error });
    }
  }

  if (req.method === 'POST') {
    try {
      
      const order = await createOrder(req.body);
      console.log("✅ Order saved:", order._id);
      res.status(201).json({ success: true, order, });

    } catch (error) {
      res.status(500).json({ message: 'Failed to create order', error });
    }
  }
};
