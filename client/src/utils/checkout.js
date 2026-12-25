let checkoutScript;

export async function openCheckout({
  key,
  order,
  event,
  user,
  onPaid,
  onDismiss,
  onFailure,
}) {
  if (!window.Razorpay) {
    checkoutScript ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        checkoutScript = undefined;
        reject(
          new Error(
            "Could not load Razorpay. Check your connection and try again.",
          ),
        );
      };
      document.head.appendChild(script);
    });
    await checkoutScript;
  }
  const checkout = new window.Razorpay({
    key,
    order_id: order.razorpayOrderId,
    amount: order.pricing?.totalPaise ?? Math.round(order.amount * 100),
    currency: "INR",
    retry: { enabled: false },
    name: "Passentry",
    description: event.title,
    prefill: { name: user.name, email: user.email, contact: user.phone },
    theme: { color: "#0037B0" },
    modal: { ondismiss: onDismiss },
    handler: (result) =>
      onPaid({
        razorpayOrderId: result.razorpay_order_id,
        razorpayPaymentId: result.razorpay_payment_id,
        razorpaySignature: result.razorpay_signature,
      }),
  });
  checkout.on("payment.failed", ({ error }) =>
    onFailure(error?.description || "Payment failed. Try again."),
  );
  checkout.open();
}
