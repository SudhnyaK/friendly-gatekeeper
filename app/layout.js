export const metadata = {
  title: 'Friendly Gatekeeper',
  description: 'Unique moderation app using Friendly_Text_Moderation Hugging Face Space',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, Arial', margin: 0, background: '#0b1020', color: '#e6e6e6' }}>
        {children}
      </body>
    </html>
  );
}
