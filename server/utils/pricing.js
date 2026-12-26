// Pricing & validity matrix shared across application submission and admin approval

const PRICING = {
  Student: {
    Monthly:   { baseFee: 130, processingFee: 15, gst: 5,  total: 150,  validityDays: 30 },
    Quarterly: { baseFee: 360, processingFee: 25, gst: 15, total: 400,  validityDays: 90 },
    Annual:    { baseFee: 1280, processingFee: 50, gst: 70, total: 1400, validityDays: 365 }
  },
  Employee: {
    Monthly:   { baseFee: 220, processingFee: 20, gst: 10, total: 250,  validityDays: 30 },
    Quarterly: { baseFee: 630, processingFee: 35, gst: 35, total: 700,  validityDays: 90 },
    Annual:    { baseFee: 2280, processingFee: 80, gst: 140, total: 2500, validityDays: 365 }
  },
  General: {
    Monthly:   { baseFee: 270, processingFee: 20, gst: 10, total: 300,  validityDays: 30 },
    Quarterly: { baseFee: 770, processingFee: 40, gst: 40, total: 850,  validityDays: 90 },
    Annual:    { baseFee: 2560, processingFee: 90, gst: 150, total: 2800, validityDays: 365 }
  }
};

function calculatePassFee(category = 'Student', plan = 'Monthly') {
  const catTable = PRICING[category] || PRICING.Student;
  return catTable[plan] || catTable.Monthly;
}

module.exports = { PRICING, calculatePassFee };
