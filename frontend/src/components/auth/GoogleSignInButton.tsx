import GoogleIcon from '@mui/icons-material/Google';
import Button from '@mui/material/Button';
import { GOOGLE_SIGN_IN_URL } from '@/constants/routes';
import { rememberReturnTo } from '@/utils/return-to';

export function GoogleSignInButton({ returnTo }: { returnTo: string }) {
  return (
    <Button
      variant="outlined"
      fullWidth
      startIcon={<GoogleIcon />}
      href={GOOGLE_SIGN_IN_URL}
      onClick={() => rememberReturnTo(returnTo)}
    >
      Продовжити з Google
    </Button>
  );
}
