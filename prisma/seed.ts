import { PrismaClient, PoolType, PoolStatus, TicketStatus, PaymentProvider, PaymentStatus } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Ethio Lottery database...");

  // Upsert demo user
  const demoUser = await prisma.user.upsert({
    where: { telegramId: BigInt(999888777) },
    update: {
      username: "demo_player",
      firstName: "Abebe",
    },
    create: {
      telegramId: BigInt(999888777),
      username: "demo_player",
      firstName: "Abebe",
      phone: "0911001122",
    },
  });

  const sampleUser2 = await prisma.user.upsert({
    where: { telegramId: BigInt(888777666) },
    update: {},
    create: {
      telegramId: BigInt(888777666),
      username: "kebede_et",
      firstName: "Kebede",
    },
  });

  // Clear existing pools if re-seeding cleanly
  const existingPools = await prisma.pool.count();
  if (existingPools > 0) {
    console.log("Database already has pools. Skipping seed creation.");
    return;
  }

  // 1. 100-slot Closet Pool (Featured)
  const closetPool = await prisma.pool.create({
    data: {
      title: "ባለ 3 በር ዘመናዊ ቁምሳጥን ሎተሪ",
      description: "አዲስ ባለ 3 በር MDF ቁምሳጥን ወይም የገንዘብ ሽልማት ያሸንፉ! 100ውም ዕድሎች ሲሞሉ በቴሌግራም የቀጥታ ቪዲዮ ዕጣ ይወጣል።",
      type: PoolType.MANUAL_VIDEO,
      totalSlots: 100,
      ticketPrice: 150,
      status: PoolStatus.OPEN,
      bannerUrl: "/images/banners/closet-banner.svg",
      featured: true,
      prizes: {
        create: [
          {
            rank: 1,
            title: "ባለ 3 በር ዘመናዊ ቁምሳጥን",
            imageUrl: "/images/prizes/closet.svg",
          },
          {
            rank: 2,
            title: "5,000 ብር ጥሬ ገንዘብ",
            imageUrl: "/images/prizes/cash.svg",
          },
          {
            rank: 3,
            title: "2,000 ብር ጥሬ ገንዘብ",
            imageUrl: "/images/prizes/cash.svg",
          },
        ],
      },
    },
  });

  // 2. 200-slot Phone Pool
  const phonePool = await prisma.pool.create({
    data: {
      title: "አይፎን 15 ፕሮ (iPhone 15 Pro) ሎተሪ",
      description: "200 ዕድለኛ ቁጥሮች ብቻ። የሚወዱትን ቁጥር ይምረጡ እና ግልጽ የቀጥታ ዕጣ ይከታተሉ!",
      type: PoolType.MANUAL_VIDEO,
      totalSlots: 200,
      ticketPrice: 200,
      status: PoolStatus.OPEN,
      bannerUrl: "/images/banners/iphone-banner.svg",
      featured: false,
      prizes: {
        create: [
          {
            rank: 1,
            title: "iPhone 15 Pro (256GB)",
            imageUrl: "/images/prizes/iphone.svg",
          },
          {
            rank: 2,
            title: "Samsung Galaxy A55",
            imageUrl: "/images/prizes/phone.svg",
          },
          {
            rank: 3,
            title: "3,000 ብር ጥሬ ገንዘብ",
            imageUrl: "/images/prizes/cash.svg",
          },
        ],
      },
    },
  });

  // 3. 300-slot Mega Home Pool
  await prisma.pool.create({
    data: {
      title: "55 ኢንች ስማርት ቲቪ እና የቤት ዕቃዎች",
      description: "300 ዕድሎች በአጠቃላይ። 55 ኢንች 4K ስማርት ቲቪ ለ1ኛ እና ለ2ኛ/3ኛ ተጨማሪ ሽልማቶች።",
      type: PoolType.MANUAL_VIDEO,
      totalSlots: 300,
      ticketPrice: 100,
      status: PoolStatus.OPEN,
      bannerUrl: "/images/banners/tv-banner.svg",
      featured: false,
      prizes: {
        create: [
          {
            rank: 1,
            title: "55\" 4K ስማርት ቲቪ",
            imageUrl: "/images/prizes/tv.svg",
          },
          {
            rank: 2,
            title: "ማይክሮዌቭ እና መፍጫ",
            imageUrl: "/images/prizes/appliance.svg",
          },
          {
            rank: 3,
            title: "2,500 ብር ጥሬ ገንዘብ",
            imageUrl: "/images/prizes/cash.svg",
          },
        ],
      },
    },
  });

  // 4. 10 ETB Quick Play Pool
  await prisma.pool.create({
    data: {
      title: "በ10 ብር — 25,000 ብር ያሸንፉ",
      description: "ፈጣን የራስ-ሰር ቁጥር ምርጫ! ሁሉም 3,000 ትኬቶች ሲሸጡ ዕጣው ወዲያውኑ ይወጣል።",
      type: PoolType.QUICK_PLAY,
      totalSlots: 3000,
      ticketPrice: 10,
      status: PoolStatus.OPEN,
      bannerUrl: "/images/banners/quickplay-banner.svg",
      featured: false,
      prizes: {
        create: [
          {
            rank: 1,
            title: "25,000 ብር ፈጣን ሽልማት",
            imageUrl: "/images/prizes/cash.svg",
          },
        ],
      },
    },
  });

  // 5. Completed Sample Pool (for Results tab)
  const completedPool = await prisma.pool.create({
    data: {
      title: "ማክቡክ ኤር M2 ዕጣ #12",
      description: "የተጠናቀቀ ዕጣ ከተቀዳ የቴሌግራም ማረጋገጫ ቪዲዮ ጋር።",
      type: PoolType.MANUAL_VIDEO,
      totalSlots: 100,
      ticketPrice: 250,
      status: PoolStatus.COMPLETED,
      drawVideoUrl: "https://t.me/ethiolottery_official/124",
      featured: false,
      prizes: {
        create: [
          {
            rank: 1,
            title: "MacBook Air M2",
            imageUrl: "/images/prizes/laptop.svg",
            winningNumber: 42,
          },
          {
            rank: 2,
            title: "AirPods Pro 2",
            imageUrl: "/images/prizes/phone.svg",
            winningNumber: 17,
          },
          {
            rank: 3,
            title: "3,000 ብር ጥሬ ገንዘብ",
            imageUrl: "/images/prizes/cash.svg",
            winningNumber: 88,
          },
        ],
      },
    },
  });

  // Add sample paid tickets to closetPool and phonePool
  const samplePayment = await prisma.payment.create({
    data: {
      userId: sampleUser2.id,
      poolId: closetPool.id,
      provider: PaymentProvider.CBE,
      txRef: "FT25091ABC12",
      amountExpected: 450,
      amountVerified: 450,
      screenshotPath: "/uploads/receipts/sample-receipt.png",
      status: PaymentStatus.AUTO_APPROVED,
    },
  });

  for (const num of [7, 23, 45]) {
    await prisma.ticket.create({
      data: {
        poolId: closetPool.id,
        number: num,
        userId: sampleUser2.id,
        status: TicketStatus.PAID,
        paymentId: samplePayment.id,
      },
    });
  }

  // Add a paid ticket for demo user on completed pool
  const completedPayment = await prisma.payment.create({
    data: {
      userId: demoUser.id,
      poolId: completedPool.id,
      provider: PaymentProvider.TELEBIRR,
      txRef: "TB99887766",
      amountExpected: 250,
      amountVerified: 250,
      screenshotPath: "/uploads/receipts/sample-receipt.png",
      status: PaymentStatus.MANUAL_APPROVED,
    },
  });

  await prisma.ticket.create({
    data: {
      poolId: completedPool.id,
      number: 42,
      userId: demoUser.id,
      status: TicketStatus.PAID,
      paymentId: completedPayment.id,
    },
  });

  // Add some sold tickets to phonePool
  const phonePayment = await prisma.payment.create({
    data: {
      userId: sampleUser2.id,
      poolId: phonePool.id,
      provider: PaymentProvider.CBE,
      txRef: "FT25091XYZ99",
      amountExpected: 400,
      amountVerified: 400,
      screenshotPath: "/uploads/receipts/sample-receipt.png",
      status: PaymentStatus.AUTO_APPROVED,
    },
  });

  for (const num of [12, 88]) {
    await prisma.ticket.create({
      data: {
        poolId: phonePool.id,
        number: num,
        userId: sampleUser2.id,
        status: TicketStatus.PAID,
        paymentId: phonePayment.id,
      },
    });
  }

  console.log("Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
