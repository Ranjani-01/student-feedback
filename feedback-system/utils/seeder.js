require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Subject = require('../models/Subject');
const Feedback = require('../models/Feedback');
const Department = require('../models/Department');
const connectDB = require('../config/db');

const seed = async () => {
  await connectDB();
  console.log('🌱 Seeding database...');

  // Clear existing
  await Promise.all([User.deleteMany({}), Subject.deleteMany({}), Feedback.deleteMany({}), Department.deleteMany({})]);

  // Departments
  const depts = await Department.insertMany([
    { name: 'Computer Science', code: 'CSE' },
    { name: 'Electronics Engineering', code: 'ECE' },
    { name: 'Mechanical Engineering', code: 'MECH' },
    { name: 'Information Technology', code: 'IT' }
  ]);

  // Admin
  const admin = await User.create({
    name: 'System Admin',
    email: process.env.ADMIN_EMAIL || 'admin@sfms.edu',
    password: process.env.ADMIN_PASSWORD || 'Admin@123',
    role: 'admin',
    department: 'Administration'
  });

  // Faculty
  const facultyData = [
    { name: 'Dr. Priya Sharma', email: 'priya@sfms.edu', department: 'Computer Science', subjects: ['Data Structures', 'Algorithms'], designation: 'Professor' },
    { name: 'Prof. Raj Kumar', email: 'raj@sfms.edu', department: 'Computer Science', subjects: ['DBMS', 'SQL'], designation: 'Associate Professor' },
    { name: 'Dr. Meena Iyer', email: 'meena@sfms.edu', department: 'Electronics Engineering', subjects: ['Digital Electronics', 'VLSI'], designation: 'Professor' },
    { name: 'Mr. Arjun Nair', email: 'arjun@sfms.edu', department: 'Information Technology', subjects: ['Web Development', 'Node.js'], designation: 'Assistant Professor' }
  ];

  const faculties = await User.insertMany(facultyData.map(f => ({ ...f, password: 'Faculty@123', role: 'faculty' })));

  // Students
  const studentData = [
    { name: 'Arun Krishnan', email: 'arun@student.edu', department: 'Computer Science', rollNumber: 'CS001', year: 3 },
    { name: 'Divya Mohan', email: 'divya@student.edu', department: 'Computer Science', rollNumber: 'CS002', year: 3 },
    { name: 'Karthik Raja', email: 'karthik@student.edu', department: 'Information Technology', rollNumber: 'IT001', year: 2 }
  ];
  const students = await User.insertMany(studentData.map(s => ({ ...s, password: 'Student@123', role: 'student' })));

  // Subjects
  const subjectData = [
    { name: 'Data Structures', code: 'CS301', department: 'Computer Science', faculty: faculties[0]._id, year: 3, semester: 5 },
    { name: 'Database Management', code: 'CS302', department: 'Computer Science', faculty: faculties[1]._id, year: 3, semester: 5 },
    { name: 'Digital Electronics', code: 'EC201', department: 'Electronics Engineering', faculty: faculties[2]._id, year: 2, semester: 3 },
    { name: 'Web Development', code: 'IT401', department: 'Information Technology', faculty: faculties[3]._id, year: 4, semester: 7 }
  ];
  const subjects = await Subject.insertMany(subjectData);

  // Feedbacks
  const feedbackData = [
    { student: students[0]._id, faculty: faculties[0]._id, subject: subjects[0]._id, subjectName: 'Data Structures', department: 'Computer Science', ratings: { subjectKnowledge: 5, teachingQuality: 5, communication: 4, labSupport: 4, overallRating: 5 }, comment: 'Excellent teacher! Explains concepts very clearly and with great examples.', isAnonymous: false, isApproved: true },
    { student: students[1]._id, faculty: faculties[0]._id, subject: subjects[0]._id, subjectName: 'Data Structures', department: 'Computer Science', ratings: { subjectKnowledge: 4, teachingQuality: 4, communication: 5, labSupport: 3, overallRating: 4 }, comment: 'Good teaching. Sometimes lab sessions are rushed.', isAnonymous: true, isApproved: true },
    { student: students[0]._id, faculty: faculties[1]._id, subject: subjects[1]._id, subjectName: 'Database Management', department: 'Computer Science', ratings: { subjectKnowledge: 3, teachingQuality: 2, communication: 2, labSupport: 2, overallRating: 2 }, comment: 'Needs improvement in communication. Not clear in explanations.', isAnonymous: false, isApproved: true },
    { student: students[2]._id, faculty: faculties[3]._id, subject: subjects[3]._id, subjectName: 'Web Development', department: 'Information Technology', ratings: { subjectKnowledge: 5, teachingQuality: 5, communication: 5, labSupport: 5, overallRating: 5 }, comment: 'Amazing! Best faculty ever. Teaches with passion and real world examples.', isAnonymous: false, isApproved: true }
  ];

  for (const fb of feedbackData) {
    await Feedback.create(fb);
  }

  // Award badges to students
  await User.findByIdAndUpdate(students[0]._id, { feedbackCount: 2, badges: [{ name: 'Active Reviewer', icon: '⭐' }] });

  console.log('\n✅ Database seeded successfully!\n');
  console.log('👤 Admin:   admin@sfms.edu / Admin@123');
  console.log('🎓 Faculty: priya@sfms.edu / Faculty@123');
  console.log('📚 Student: arun@student.edu / Student@123\n');

  process.exit(0);
};

seed().catch(err => {
  console.error('❌ Seed error:', err);
  process.exit(1);
});
