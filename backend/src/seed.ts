import { PrismaClient, Role, ConsultationStatus, RiskClassification } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Clear database
  await prisma.auditLog.deleteMany({});
  await prisma.medicalRecordAddendum.deleteMany({});
  await prisma.medicalRecord.deleteMany({});
  await prisma.consultation.deleteMany({});
  await prisma.patient.deleteMany({});
  await prisma.user.deleteMany({});

  const passwordHash = await bcrypt.hash('password123', 10);

  // Create Users
  const admin = await prisma.user.create({
    data: {
      email: 'admin@bencorp.com',
      name: 'Admin BenCorp',
      passwordHash,
      role: Role.ADMIN,
    },
  });

  const nurse = await prisma.user.create({
    data: {
      email: 'enfermeiro@bencorp.com',
      name: 'Enf. Mariana Costa',
      passwordHash,
      role: Role.ENFERMEIRO,
    },
  });

  const doctor = await prisma.user.create({
    data: {
      email: 'medico@bencorp.com',
      name: 'Dr. Roberto Santos',
      passwordHash,
      role: Role.MEDICO,
    },
  });

  console.log('✅ Users seeded');

  // Create Patients
  const patient1 = await prisma.patient.create({
    data: {
      name: 'Ana Silva Santos',
      cpf: '123.456.789-00',
      email: 'ana.silva@example.com',
      phone: '(11) 98765-4321',
      birthDate: new Date('1990-05-15'),
    },
  });

  const patient2 = await prisma.patient.create({
    data: {
      name: 'João Pedro Oliveira',
      cpf: '987.654.321-11',
      email: 'joao.pedro@example.com',
      phone: '(11) 97654-3210',
      birthDate: new Date('1985-11-22'),
    },
  });

  const patient3 = await prisma.patient.create({
    data: {
      name: 'Carla Dias Souza',
      cpf: '456.789.123-22',
      email: 'carla.dias@example.com',
      phone: '(21) 96543-2109',
      birthDate: new Date('1995-02-10'),
    },
  });

  const patient4 = await prisma.patient.create({
    data: {
      name: 'Marcos Vinícius Alves',
      cpf: '789.123.456-33',
      email: 'marcos.alves@example.com',
      phone: '(31) 95432-1098',
      birthDate: new Date('2000-08-30'),
    },
  });

  console.log('✅ Patients seeded');

  // Create Consultations
  // 1. Finished consultation with medical record
  const consultation1 = await prisma.consultation.create({
    data: {
      patientId: patient1.id,
      professionalId: nurse.id,
      status: ConsultationStatus.FINALIZADO,
      riskClassification: RiskClassification.VERDE,
      complaint: 'Paciente relata dor de cabeça leve e coriza há 2 dias. Nega febre.',
      bloodPressure: '120/80',
      temperature: 36.6,
      heartRate: 72,
      oxygenSaturation: 99,
      queueEntryTime: new Date(Date.now() - 3 * 3600000), // 3 hours ago
      startTime: new Date(Date.now() - 2.5 * 3600000),
      endTime: new Date(Date.now() - 2.2 * 3600000),
      roomName: 'room-ana-silva-abc',
    },
  });

  const record1 = await prisma.medicalRecord.create({
    data: {
      consultationId: consultation1.id,
      patientId: patient1.id,
      authorId: nurse.id,
      summary: 'Triagem realizada pela enfermagem. Sinais vitais normais. Coriza e cefaleia leve. Orientada a repouso e hidratação.',
      diagnosis: 'Resfriado comum (CID10 J00)',
      prescription: 'Soro fisiológico 0,9% nas narinas se necessário. Paracetamol 500mg de 6/6h se dor.',
    },
  });

  // Create Audit Log for the record access
  await prisma.auditLog.create({
    data: {
      userId: nurse.id,
      userName: nurse.name,
      patientId: patient1.id,
      action: 'CREATE_RECORD',
      endpoint: '/api/medical-records',
      details: `Created medical record for consultation ${consultation1.id}`,
    },
  });

  // 2. Waiting consultation (high priority)
  await prisma.consultation.create({
    data: {
      patientId: patient2.id,
      status: ConsultationStatus.AGUARDANDO,
      riskClassification: RiskClassification.VERMELHO,
      complaint: 'Paciente relata dor torácica de forte intensidade irradiando para o braço esquerdo há 30 minutos. Sudorese intensa.',
      bloodPressure: '150/95',
      temperature: 36.8,
      heartRate: 110,
      oxygenSaturation: 94,
      queueEntryTime: new Date(Date.now() - 15 * 60000), // 15 mins ago
      roomName: `room-joao-pedro-${Math.random().toString(36).substring(7)}`,
    },
  });

  // 3. Waiting consultation (medium priority)
  await prisma.consultation.create({
    data: {
      patientId: patient3.id,
      status: ConsultationStatus.AGUARDANDO,
      riskClassification: RiskClassification.AMARELO,
      complaint: 'Paciente apresenta febre alta aferida em 38.9°C há 1 dia, associada a dor no corpo e calafrios.',
      bloodPressure: '110/70',
      temperature: 38.9,
      heartRate: 95,
      oxygenSaturation: 97,
      queueEntryTime: new Date(Date.now() - 40 * 60000), // 40 mins ago
      roomName: `room-carla-dias-${Math.random().toString(36).substring(7)}`,
    },
  });

  // 4. Waiting consultation (low priority)
  await prisma.consultation.create({
    data: {
      patientId: patient4.id,
      status: ConsultationStatus.AGUARDANDO,
      riskClassification: RiskClassification.VERDE,
      complaint: 'Queixa de dor lombar crônica após carregar peso no dia anterior. Sem sinais de alerta.',
      bloodPressure: '120/80',
      temperature: 36.4,
      heartRate: 68,
      oxygenSaturation: 99,
      queueEntryTime: new Date(Date.now() - 90 * 60000), // 1.5 hours ago
      roomName: `room-marcos-vinicius-${Math.random().toString(36).substring(7)}`,
    },
  });

  console.log('✅ Consultations and queue entries seeded');
  console.log('🌱 Seeding finished successfully!');
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
