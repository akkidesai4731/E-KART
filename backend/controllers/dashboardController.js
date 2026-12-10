const Product = require("../models/Product.js");
const Order = require("../models/Order.js");

const getDashboardStats = async (req, res) => {
  try {
    // Prepare the last six calendar months.
    const now = new Date();
    const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const months = [];

    for (let i = 0; i < 6; i++) {
      const date = new Date(
        sixMonthsAgo.getFullYear(),
        sixMonthsAgo.getMonth() + i,
        1,
      );

      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
        2,
        "0",
      )}`;

      months.push({
        key,
        month: date.toLocaleDateString("en-IN", {
          month: "short",
          year: "numeric",
        }),
        revenue: 0,
      });
    }

    const monthStart = sixMonthsAgo;

    const [
      totalProducts,
      activeProducts,
      outOfStockProducts,
      inventory,
      totalOrders,
      pendingOrders,
      processingOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
      paidOrders,
      refundedOrders,
      revenueResult,
      uniqueCustomerEmails,
      monthlyRevenue,
      recentOrders,
    ] = await Promise.all([
      Product.countDocuments({}),

      // Products are treated as active unless explicitly disabled.
      // Your current Product schema does not define isActive.
      Product.countDocuments({ isActive: { $ne: false } }),

      Product.countDocuments({ stock: { $lte: 0 } }),

      Product.aggregate([
        {
          $group: {
            _id: null,
            totalUnits: { $sum: { $ifNull: ["$stock", 0] } },
            totalInventoryValue: {
              $sum: {
                $multiply: [
                  { $ifNull: ["$price", 0] },
                  { $ifNull: ["$stock", 0] },
                ],
              },
            },
          },
        },
      ]),

      Order.countDocuments({}),

      Order.countDocuments({ orderStatus: "Pending" }),
      Order.countDocuments({ orderStatus: "Processing" }),
      Order.countDocuments({ orderStatus: "Shipped" }),
      Order.countDocuments({ orderStatus: "Delivered" }),
      Order.countDocuments({ orderStatus: "Cancelled" }),

      Order.countDocuments({ paymentStatus: "Paid" }),
      Order.countDocuments({ paymentStatus: "Refunded" }),

      // Revenue includes successfully paid orders only.
      Order.aggregate([
        {
          $match: {
            paymentStatus: "Paid",
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$totalAmount" },
          },
        },
      ]),

      // Counts unique customers who have placed an order.
      Order.distinct("customer.email", {
        "customer.email": {
          $exists: true,
          $ne: "",
        },
      }),

      // Monthly paid revenue for the last six months.
      Order.aggregate([
        {
          $match: {
            paymentStatus: "Paid",
            createdAt: { $gte: monthStart },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m",
                date: "$createdAt",
                timezone: "Asia/Kolkata",
              },
            },
            revenue: { $sum: "$totalAmount" },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // Latest six orders for the dashboard.
      Order.find({})
        .sort({ createdAt: -1 })
        .limit(6)
        .select(
          "orderNumber customer.name customer.email totalAmount paymentMethod paymentStatus orderStatus createdAt",
        )
        .lean(),
    ]);

    const inventorySummary = inventory[0] || {
      totalUnits: 0,
      totalInventoryValue: 0,
    };

    const revenue = revenueResult[0]?.totalRevenue || 0;

    const monthlyMap = new Map(monthlyRevenue.map((item) => [item._id, item]));

    const salesChart = months.map((month) => {
      const data = monthlyMap.get(month.key);

      return {
        month: month.month,
        revenue: data?.revenue || 0,
        orders: data?.orders || 0,
      };
    });

    return res.status(200).json({
      success: true,
      message: "Dashboard statistics fetched successfully",

      data: {
        // Inventory
        totalProducts,
        activeProducts,
        outOfStockProducts,
        totalUnits: inventorySummary.totalUnits,
        totalInventoryValue: inventorySummary.totalInventoryValue,

        // Orders
        totalOrders,
        pendingOrders,
        processingOrders,
        shippedOrders,
        deliveredOrders,
        cancelledOrders,

        // Payments and revenue
        paidOrders,
        refundedOrders,
        totalRevenue: revenue,

        // Unique emails among customers who have placed orders
        totalCustomers: uniqueCustomerEmails.length,

        // Chart and recent activity
        salesChart,
        recentOrders,
      },
    });
  } catch (error) {
    console.error("Dashboard statistics error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch dashboard statistics",
      error: error.message,
    });
  }
};

module.exports = {
  getDashboardStats,
};
