import './globals.css';

export const metadata = { title: 'ODMSMS - Digital Marketing Service Management' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
