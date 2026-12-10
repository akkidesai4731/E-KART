const Product = require("../models/Product");

const getDashboardStats = async (req, res) => {
  try {
    // Fetch product counts
    const [totalProducts, activeProducts, outOfStockProducts, inventory] =
      await Promise.all([
        Product.countDocuments({}),

        Product.countDocuments({ isActive: true }),

        Product.countDocuments({ stock: { $lte: 0 } }),

        Product.aggregate([
          {
            $group: {
              _id: null,

              totalUnits: {
                $sum: {
                  $convert: {
                    input: "$stock",
                    to: "double",
                    onError: 0,
                    onNull: 0,
                  },
                },
              },

              totalInventoryValue: {
                $sum: {
                  $multiply: [
                    {
                      $convert: {
                        input: "$price",
                        to: "double",
                        onError: 0,
                        onNull: 0,
                      },
                    },
                    {
                      $convert: {
                        input: "$stock",
                        to: "double",
                        onError: 0,
                        onNull: 0,
                      },
                    },
                  ],
                },
              },
            },
          },
        ]),
      ]);

    const summary = inventory[0] || {
      totalUnits: 0,
      totalInventoryValue: 0,
    };

    return res.status(200).json({
      success: true,
      message: "Dashboard statistics fetched successfully",

      data: {
        totalProducts,
        activeProducts,
        outOfStockProducts,
        totalUnits: summary.totalUnits,
        totalInventoryValue: summary.totalInventoryValue,
      },
    });
  } catch (error) {
    console.error("Dashboard Stats Controller Error:", error);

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
