import localFont from 'next/font/local';
import styles from './theme.module.css';

const kanit = localFont({
  src: [
    { path: './fonts/Kanit-Regular.ttf', weight: '400' },
    { path: './fonts/Kanit-Medium.ttf', weight: '500' },
    { path: './fonts/Kanit-SemiBold.ttf', weight: '600' },
    { path: './fonts/Kanit-Bold.ttf', weight: '700' },
  ],
  variable: '--font-ncsa',
  display: 'swap',
});

export const ncsaTheme = `${styles.theme} ${kanit.variable}`;
