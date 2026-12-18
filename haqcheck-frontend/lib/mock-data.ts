export const analysis = {
  document_type: 'Electricity bill',
  summary_urdu: 'یہ آپ کا بجلی کا بل ہے۔ اس میں موجودہ ماہ کے بجلی کے اخراجات، ٹیکس اور ادائیگی کی آخری تاریخ درج ہے۔ مقررہ تاریخ کے بعد ادائیگی کرنے پر اضافی سرچارج لاگو ہو سکتا ہے۔',
  amounts: [
    { label: 'Total amount', value: 'Rs. 8,450', source_quote: 'Payable within due date: Rs. 8,450', page: 1 },
    { label: 'After due date', value: 'Rs. 8,875', source_quote: 'Payable after due date: Rs. 8,875', page: 1 }
  ],
  deadlines: [{ label: 'Payment due date', date: '28 Dec 2026', consequence_urdu: 'آخری تاریخ کے بعد اضافی رقم ادا کرنا پڑ سکتی ہے۔', source_quote: 'Due date: 28-12-2026', page: 1 }],
  obligations_urdu: ['بل کی ادائیگی آخری تاریخ تک کریں۔', 'ادائیگی کی رسید اپنے پاس محفوظ رکھیں۔'],
  risk_flags: [{ title_urdu: 'تاخیر سے ادائیگی کا سرچارج', severity: 'high', explanation_urdu: 'آخری تاریخ کے بعد بل کی رقم بڑھ سکتی ہے۔', source_quote: 'Payable after due date: Rs. 8,875', page: 1 }],
  parties: [{ name: 'Demo Consumer', role: 'Customer' }],
  reference_numbers: [{ label: 'Reference number', value: '12345678901234' }]
};
