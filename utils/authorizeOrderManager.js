import jwt from "jsonwebtoken";
import User from "../models/User";

const authorizeOrderManager = async (req, res) => {
  const authorization = req.headers.authorization || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : null;

  if (!token) {
    res.status(401).json({ message: "Please sign in to manage orders." });
    return false;
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("name isSeller").lean();

    if (!user || user.isSeller !== true || user.name?.trim().toLowerCase() !== "amr") {
      res.status(403).json({ message: "You are not allowed to manage orders." });
      return false;
    }

    return true;
  } catch {
    res.status(401).json({ message: "Your session is invalid or expired." });
    return false;
  }
};

export default authorizeOrderManager;
