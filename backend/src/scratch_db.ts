import { prisma } from './config/prisma';

async function main() {
  const patients = await prisma.patient.findMany();
  const consultations = await prisma.consultation.findMany();
  console.log('PATIENTSCOUNT:', patients.length);
  console.log('PATIENTS:', patients.map(p => ({ id: p.id, name: p.name, cpf: p.cpf })));
  console.log('CONSULTATIONS:', consultations.map(c => ({ id: c.id, patientId: c.patientId, status: c.status })));
}

main().catch(err => {
  console.error(err);
});
