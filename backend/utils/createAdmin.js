import dns from 'node:dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);

import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import User from '../models/user.model.js';

/**
 * Controlled Server-Side Administrative Setup Command
 * Usage:
 *   node utils/createAdmin.js <email> <password> [name]
 * or via Environment Variables:
 *   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=SecretPassword node utils/createAdmin.js
 */
async function provisionAdmin() {
  const args = process.argv.slice(2);
  const email = (process.env.ADMIN_EMAIL || args[0] || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD || args[1] || '';
  const name = process.env.ADMIN_NAME || args[2] || 'System Administrator';

  if (!email || !password) {
    console.error('Error: Email and password are required to provision an administrator.');
    console.log('\nUsage:');
    console.log('  node utils/createAdmin.js <email> <password> [name]');
    console.log('or:');
    console.log('  ADMIN_EMAIL="admin@domain.com" ADMIN_PASSWORD="SecretPassword" node utils/createAdmin.js\n');
    process.exit(1);
  }

  try {
    await connectDB();

    let user = await User.findOne({ email });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    if (user) {
      user.role = 'ADMIN';
      user.password = hashedPassword;
      user.isEmailVerified = true;
      user.isVerified = true;
      user.isActive = true;
      user.status = 'ACTIVE';
      if (name && name !== 'System Administrator') {
        user.name = name;
      }
      await user.save();
      console.log(`[ADMIN SETUP] Successfully promoted existing user ${email} to Administrator.`);
    } else {
      user = new User({
        name,
        email,
        password: hashedPassword,
        role: 'ADMIN',
        isEmailVerified: true,
        isVerified: true,
        isActive: true,
        status: 'ACTIVE',
      });
      await user.save();
      console.log(`[ADMIN SETUP] Successfully created new Administrator account: ${email}`);
    }

    await mongoose.disconnect();
    console.log('[ADMIN SETUP] Database connection closed.');
    process.exit(0);
  } catch (err) {
    console.error('[ADMIN SETUP ERROR]:', err.message);
    process.exit(1);
  }
}

provisionAdmin();
