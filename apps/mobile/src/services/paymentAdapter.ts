import * as Linking from 'expo-linking';
import type { CheckoutSessionResult, OrderPaymentStatus } from '../types/api';
import { apiRequest } from './apiClient';

/**
 * PaymentAdapter abstraction:
 * - In Expo Go: uses HostedCheckoutPaymentAdapter (opens Stripe Hosted Checkout in browser).
 * - In EAS Development/Production Build: swap or extend with NativeStripeSdkPaymentAdapter
 *   using `@stripe/stripe-react-native` PaymentSheet without touching Checkout UI logic.
 */
export interface PaymentAdapter {
  readonly mode: 'hosted_checkout' | 'native_sdk';
  startPayment(orderId: string): Promise<{
    launched: boolean;
    session: CheckoutSessionResult;
  }>;
  verifyPaymentStatus(orderId: string): Promise<OrderPaymentStatus>;
}

export const hostedCheckoutPaymentAdapter: PaymentAdapter = {
  mode: 'hosted_checkout',

  async startPayment(orderId: string) {
    const session = await apiRequest<CheckoutSessionResult>(
      `/payments/orders/${orderId}/checkout-session`,
      {
        method: 'POST',
        authenticated: true,
      }
    );

    const canOpen = await Linking.canOpenURL(session.checkoutUrl);
    if (canOpen) {
      await Linking.openURL(session.checkoutUrl);
    }

    return {
      launched: canOpen,
      session,
    };
  },

  /**
   * NEVER trust deep-link query params for payment confirmation.
   * Always fetch authoritative payment & order status directly from Backend.
   */
  async verifyPaymentStatus(orderId: string): Promise<OrderPaymentStatus> {
    return apiRequest<OrderPaymentStatus>(`/payments/orders/${orderId}/status`, {
      authenticated: true,
    });
  },
};
