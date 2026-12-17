import * as LocalAuthentication from 'expo-local-authentication';

export interface BiometricAvailability {
  supported: boolean;
  enrolled: boolean;
}

export async function checkBiometricAvailability(): Promise<BiometricAvailability> {
  try {
    const [supported, enrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);
    return { supported, enrolled };
  } catch {
    return { supported: false, enrolled: false };
  }
}

export async function promptBiometricUnlock(
  promptMessage = 'Authenticate to unlock SecureShop'
): Promise<{ success: boolean; errorMessage?: string }> {
  try {
    const availability = await checkBiometricAvailability();
    if (!availability.supported || !availability.enrolled) {
      return {
        success: false,
        errorMessage: 'Biometric authentication is not set up on this device.',
      };
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use Device Passcode',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });

    if (result.success) {
      return { success: true };
    }

    return {
      success: false,
      errorMessage: 'Authentication cancelled or failed.',
    };
  } catch {
    return {
      success: false,
      errorMessage: 'Unable to run biometric verification.',
    };
  }
}
