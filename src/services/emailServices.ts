import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: process.env.SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  },
  tls: {
    rejectUnauthorized: false
  }
});

transporter.verify((error) => {
  if (error) {
    console.error('Yandex SMTP connection error:', error);
  } else {
    console.log('Yandex SMTP ready');
  }
});

export const sendVerificationEmail = async (email: string, code: string) => {
  await transporter.sendMail({
    from: `"New Home" <${process.env.FROM_EMAIL}>`,
    to: email,
    subject: 'New Home: Подтверждение регистрации',
    html: `Ваш код: <b>${code}</b>`
  });
};

export const sendPasswordResetEmail = async (email: string, code: string) => {
  await transporter.sendMail({
    from: `"New Home" <${process.env.FROM_EMAIL}>`,
    to: email,
    subject: 'New Home: Сброс пароля',
    html: `
      <h2>Сброс пароля</h2>
      <p>Ваш код для сброса пароля: <strong>${code}</strong></p>
      <p>Код действителен в течение 1 часа.</p>
      <p>Если вы не запрашивали сброс, немедленно сообщите в поддержку.</p>
    `
  });
};
