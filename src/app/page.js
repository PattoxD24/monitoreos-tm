"use client";

import Image from "next/image";
import { useState, useEffect } from "react";
import StudentModal from "@/components/StudentModal";
import downloadZipWithImages from "@/Utils/downloadZipWithImages";
import ArchivedModal from "@/components/ArchivedModal";
import StudentList from "@/components/StudentList";
import useStudentData from "@/hooks/useStudentData";
import Loading from "@/components/Loading";
import Sidebar from "@/components/Sidebar";
import SortAndFilterControls from "@/components/SortAndFilterControls"
import ColumnModal from "@/components/ColumnModal";
import ScriptsModal from "@/components/ScriptsModal";
import ReportModal from "@/components/ReportModal";
import dynamic from "next/dynamic";
import SidebarNav from "@/components/SidebarNav";
import Link from "next/link";
import { computeSubjectStatus } from "@/Utils/predictions";
import { getPonderationsForRow, inferStudentSemester } from "@/Utils/subjectIdentity";
import { MdTrendingDown, MdWarningAmber, MdCancel } from "react-icons/md";

const FileUploader = dynamic(() => import("@/components/FileUploader"),{ ssr: false });

export default function Home() {
  const [showColumnSelector, setShowColumnSelector] = useState(false);
  const [showColumnModal, setShowColumnModal] = useState(false);
  const [showArchivedModal, setShowArchivedModal] = useState(false);
  const [showScriptsModal, setShowScriptsModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showWhatsappInput, setShowWhatsappInput] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortOrder, setSortOrder] = useState("original");
  const [isAscending, setIsAscending] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [showUploader, setShowUploader] = useState(true);
  const [scripts, setScripts] = useState([]);
  const [whatsapp, setWhatsapp] = useState("");
  const [uniqueTeachers, setUniqueTeachers] = useState([]);
  const [uniqueTutors, setUniqueTutors] = useState([]);
  const [uniqueGroups, setUniqueGroups] = useState([]);
  const [uniqueSubjects, setUniqueSubjects] = useState([]);
  const [uniqueScholarships, setUniqueScholarships] = useState([]);
  const [uniqueTeams, setUniqueTeams] = useState([]);
  const [uniqueSubjectCounts, setUniqueSubjectCounts] = useState([]);
  const [uniqueSemesters, setUniqueSemesters] = useState([]);
  const [selectedTeacher, setSelectedTeacher] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("");
  const [selectedTutor, setSelectedTutor] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedScholarship, setSelectedScholarship] = useState("");
  const [selectedTeam, setSelectedTeam] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedSubjectCount, setSelectedSubjectCount] = useState("");
  const [selectedSemester, setSelectedSemester] = useState("");
  const defaultVisibleColumns = {
    Matrícula: true,
    "Nombre del alumno": true,
    "Nombre de la materia": true,
    "Semestre": true,
    "# Grupo": true,
    "Límite de faltas": true,
    "Faltas del alumno": true,
    "Límite de NE": true,
    "NE alumno": true,
    Ponderado: true,
  };

  const {
    studentData,
    setStudentData,
    archivedStudents,
    columns,
    visibleColumns,
    ponderationData,
    nomenclatureMap,
    selectedStudent,
    setSelectedStudent,
    setArchivedStudents,
    handleFile1Change,
    handleFile2Change,
    handleProcessFiles,
    filteredData,
    setVisibleColumns,
    clearAllData,
    hasLoadedData,
    notification,
  } = useStudentData(defaultVisibleColumns);

  useEffect(() => {
    if (hasLoadedData || Object.keys(filteredData).length > 0) {
      setShowUploader(false);
    } else {
      setShowUploader(true);
    }
  }, [hasLoadedData, filteredData]);

  // Atajo de teclado: Cmd+J (Mac) / Ctrl+J para abrir/cerrar modal de columnas
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "j") {
        e.preventDefault();
        setShowColumnModal((prev) => !prev);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    const teachers = new Set();
    const tutors = new Set();
    const groups = new Set();
    const materias = new Set();
    const scholarships = new Set();
    const teams = new Set();
    const subjectCounts = new Set();

    Object.values(filteredData).forEach(subjects => {
      subjects.forEach(subject => {
        if (subject['Nombre del profesor']) {
          teachers.add(subject['Nombre del profesor']);
        }
        // El tutor se obtiene del objeto del estudiante base, no de cada materia; se calculará después
        if (subject['# Grupo']) {
          groups.add(subject['# Grupo']);
        }
        if (subject['Nombre de la materia']) {
          materias.add(subject['Nombre de la materia']);
        }
      });
      subjectCounts.add(subjects.length);
    });

    // Extraer tutores desde studentData
    studentData.forEach((st) => {
      if (st.tutor) tutors.add(st.tutor);
      if (st.beca) scholarships.add(st.beca);
      if (st.equipoRepresentativo) teams.add(st.equipoRepresentativo);
    });

    setUniqueTeachers(Array.from(teachers).sort());
    setUniqueTutors(Array.from(tutors).sort());
    setUniqueGroups(Array.from(groups).sort());
    setUniqueSubjects(Array.from(materias).sort());
    setUniqueScholarships(Array.from(scholarships).sort());
    setUniqueTeams(Array.from(teams).sort());
    setUniqueSubjectCounts(Array.from(subjectCounts).sort((a, b) => a - b));

    const semesters = new Set();
    Object.entries(filteredData).forEach(([matricula, subjects]) => {
      const result = inferStudentSemester(subjects);
      if (result) semesters.add(result.maxSemester);
    });
    setUniqueSemesters(Array.from(semesters).sort((a, b) => a - b));
  }, [filteredData, studentData]);

  const handleProcessFilesWithHide = async () => {
    await handleProcessFiles();
    setShowUploader(false);
  }

  const toggleColumnVisibility = (column) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [column]: !prev[column],
    }));
  };

  const toggleShowScriptsModal = () => setShowScriptsModal(!showScriptsModal);
  const closeScriptsModal = () => setShowScriptsModal(false);

  const getFilledAColumns = (rows) => {
    const maxColumns = 50;
    const alphanumericPattern = /^[a-zA-Z0-9]+$/;

    return Array.from({ length: maxColumns }, (_, i) => `A${i + 1}`).filter((col) =>
      rows.some((row) => alphanumericPattern.test(row[col] || ""))
    );
  };

  const reorderColumns = (columnsToDisplay, aColumns) => {
    const indexOfPonderado = columnsToDisplay.indexOf("Ponderado");
    if (indexOfPonderado === -1) return [...columnsToDisplay, ...aColumns];

    return [
      ...columnsToDisplay.slice(0, indexOfPonderado),
      ...aColumns,
      ...columnsToDisplay.slice(indexOfPonderado),
    ];
  };

  const openModal = (student) => {
    setSelectedStudent(student);
  };

  const closeModal = () => {
    setSelectedStudent(null);
  };

  const handleNavigateStudent = (direction) => {
    if (!selectedStudent) return;
    const currentIndex = filteredStudents.findIndex(
      (s) => s.matricula === selectedStudent.matricula
    );
    if (currentIndex === -1) return;
    const nextIndex = currentIndex + direction;
    if (nextIndex >= 0 && nextIndex < filteredStudents.length) {
      setSelectedStudent(filteredStudents[nextIndex]);
    }
  };

  const handleArchiveFromModal = (matricula) => {
    const currentIndex = filteredStudents.findIndex(
      (s) => s.matricula === matricula
    );
    handleDeleteStudent(matricula);
    // Navegar al siguiente alumno tras archivar
    const remaining = filteredStudents.filter((s) => s.matricula !== matricula);
    if (remaining.length === 0) {
      setSelectedStudent(null);
    } else if (currentIndex < remaining.length) {
      setSelectedStudent(remaining[currentIndex]);
    } else {
      setSelectedStudent(remaining[remaining.length - 1]);
    }
  };

  // Calcular número de "NE", "NP" y mínimo "Ponderado" por estudiante
  const calculateSortingCriteria = (student) => {
    const studentMatricula = student.matricula;
    const studentSubjects = filteredData[studentMatricula] || [];
  
    let neCount = 0;
    let npCount = 0;
    let minPonderado = Infinity;
    let totalFaltas = 0;
    let hasNP = false;
  
    studentSubjects.forEach((subject) => {
      const lastAColumn = Object.keys(subject)
        .filter((col) => /^A\d+$/.test(col) && subject[col])
        .sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)))
        .pop();
  
      if (lastAColumn && subject[lastAColumn] === "NE") {
        neCount += 1;
      }
      
      if (lastAColumn && subject[lastAColumn] === "NP") {
        npCount += 1;
        hasNP = true;
      }
  
      // Check for NP in ponderado or any activity column
      if (subject.Ponderado === "NP") {
        hasNP = true;
        npCount += 1;
      }
      
      // Check all activity columns for NP
      Object.keys(subject).forEach(col => {
        if (/^A\d+$/.test(col) && subject[col] === "NP") {
          hasNP = true;
        }
      });
  
      if (subject.Ponderado && !isNaN(subject.Ponderado) && subject.Ponderado !== "NP") {
        minPonderado = Math.min(minPonderado, parseInt(subject.Ponderado));
      }
  
      // Sumar faltas de cada materia
      if (subject["Faltas del alumno"] && !isNaN(subject["Faltas del alumno"])) {
        totalFaltas += parseInt(subject["Faltas del alumno"]);
      }
    });
  
    // Determinar el color de fondo según el valor de `minPonderado` y estado NP
    let backgroundColor = "";
    if (hasNP) {
      backgroundColor = "#E6D3FF"; // Púrpura suave para NP (highest priority)
    } else if (minPonderado === Infinity) {
      backgroundColor = "#F0F0F0"; // Gris si no hay ponderado
    } else if (minPonderado < 70) {
      backgroundColor = "#FFCCCC"; // Rojo suave
    } else if (minPonderado >= 70 && minPonderado <= 75) {
      backgroundColor = "#FFD9B3"; // Naranja suave
    } else if (minPonderado >= 76 && minPonderado <= 84) {
      backgroundColor = "#FFFFCC"; // Amarillo suave
    } else {
      backgroundColor = "#CCFFCC"; // Verde suave
    }
  
    const semesterInfo = inferStudentSemester(studentSubjects);
    const semester = semesterInfo?.maxSemester || null;

    return { neCount, npCount, hasNP, minPonderado, backgroundColor, totalFaltas, semester };
  };

  const sortStudents = (students) => {
    return [...students].sort((a, b) => {
      let comparison = 0;
      if (sortOrder === "matricula") {
        comparison = (a.matricula ?? "").localeCompare(b.matricula ?? "");
      } else if (sortOrder === "nombre") {
        comparison = (a.preferredName ?? "").localeCompare(b.preferredName ?? "");
      } else if (sortOrder === "faltas") {
        comparison = a.totalFaltas - b.totalFaltas;
      } else if (sortOrder === "original") {
        // Priority order: NP (highest) > NE > low ponderado
        const aIsInfinity = a.minPonderado === Infinity;
        const bIsInfinity = b.minPonderado === Infinity;
        if (aIsInfinity !== bIsInfinity) {
          comparison = aIsInfinity ? -1 : 1; // Infinity students come first
        } else if (a.hasNP !== b.hasNP) {
          comparison = b.hasNP ? 1 : -1; // NP students come first
        } else if (a.neCount !== b.neCount) {
          comparison = b.neCount - a.neCount; // More NE comes first
        } else {
          comparison = a.minPonderado - b.minPonderado; // Lower ponderado comes first
        }
      }
      return isAscending ? comparison : -comparison;
    });
  };
  
  // Ordenar los estudiantes
  const sortedStudents = sortStudents([...studentData].map((student) => {
    const criteria = calculateSortingCriteria(student);
    return { ...student, ...criteria };
  }));

  // Filtrar los estudiantes según el término de búsqueda
  const filteredStudents = sortedStudents.filter((student) => {
    const search = searchTerm.toLowerCase();
    const matchesSearch = (student.matricula ?? "").toLowerCase().includes(search) ||
      student.preferredName?.toLowerCase().includes(search) ||
      (student.fullName ?? "").toLowerCase().includes(search);

    const studentSubjects = filteredData[student.matricula] || [];
    const matchesTeacher = !selectedTeacher || 
      studentSubjects.some(subject => subject['Nombre del profesor'] === selectedTeacher);
    const matchesGroup = !selectedGroup ||
      studentSubjects.some(subject => subject['# Grupo'].toString() === selectedGroup.toString());
    const matchesSubject = !selectedSubject ||
      studentSubjects.some(subject => subject['Nombre de la materia'] === selectedSubject);
    const matchesTutor = !selectedTutor || (student.tutor === selectedTutor);
    const matchesScholarship = !selectedScholarship || (student.beca === selectedScholarship);
    const matchesTeam = !selectedTeam || (student.equipoRepresentativo === selectedTeam);
    const matchesColor = !selectedColor || student.backgroundColor === selectedColor;
    const subjectCount = filteredData[student.matricula]?.length || 0;
    const matchesSubjectCount = !selectedSubjectCount || subjectCount === parseInt(selectedSubjectCount);
    const matchesSemester = !selectedSemester || student.semester?.toString() === selectedSemester;

    return matchesSearch && matchesTeacher && matchesGroup && matchesSubject && matchesTutor && matchesScholarship && matchesTeam && matchesColor && matchesSubjectCount && matchesSemester;
  });

  const handleDeleteStudent = (matricula) => {
    setStudentData((prevData) => {
      const updatedData = prevData.filter((student) => student.matricula !== matricula);
      const archivedStudent = prevData.find((student) => student.matricula === matricula);
      setArchivedStudents((prevArchived) => {
        if (!prevArchived.some((student) => student.matricula === matricula)) {
          return [...prevArchived, archivedStudent]; 
        }
        return prevArchived;
      });
      return updatedData;
    });
  };

  const restoreStudent = (matricula) => {
    setArchivedStudents((prevArchived) => {
      const updatedArchived = prevArchived.filter((student) => student.matricula !== matricula);
      const restoredStudent = prevArchived.find((student) => student.matricula === matricula);
      setStudentData((prevData) => {
        if (!prevData.some((student) => student.matricula === matricula)) {
          return [...prevData, restoredStudent];
        }
        return prevData;
      })
      return updatedArchived;
    });
  };

  const restoreAllStudents = () => {

    setArchivedStudents((prevArchived) => {
      const updatedArchived = [];
      prevArchived.forEach((student) => {
        setStudentData((prevData) => {
          if (!prevData.some((studentPrev) => studentPrev.matricula === student.matricula)) {
            return [...prevData, student];
          }
          return prevData;
        });
      });
      return updatedArchived;
    }
    );
  };

  const toggleSortDirection = () => setIsAscending(!isAscending)

  const downloadZip = () => { downloadZipWithImages(studentData, filteredData, getFilledAColumns, reorderColumns, visibleColumns, setIsLoading)};

  const handleClearAllData = () => {
    clearAllData();
    setShowUploader(true);
  };

  // Calculate the status counters for students (using prediction logic)
  const calculateStatusCounters = () => {
    let bajoPromedioCount = 0;
    let peligroCount = 0; // peligro de recursar
    let recursarCount = 0;

    Object.entries(filteredData).forEach(([studentId, subjects]) => {
      let hasRecursar = false;
      let hasPeligro = false; // peligro de recursar
      let hasBajoPromedio = false;
      let hasFaltas = false;
      let hasNE = false;

      subjects.forEach(subject => {
        const nombreMateria = subject['Nombre de la materia'];
        const ponderacionesMateria = getPonderationsForRow(subject, ponderationData);
        const status = computeSubjectStatus(subject, ponderacionesMateria);

        if (status.statusText === 'Recursar') hasRecursar = true;
        else if (status.statusText === 'Peligro') hasPeligro = true;
        else if (status.statusText === 'Faltas') hasFaltas = true;
        else if (status.statusText === 'NE') hasNE = true;
        else if (status.statusText === 'Bajo promedio') hasBajoPromedio = true;
      });

      if (hasRecursar) recursarCount++;
      else if (hasPeligro) peligroCount++;
      else if (hasFaltas) {/* reserved, not shown */}
      else if (hasNE) {/* reserved, not shown */}
      else if (hasBajoPromedio) bajoPromedioCount++;
    });

    return { bajoPromedioCount, peligroCount, recursarCount };
  };

  // Calculate status counters whenever filteredData changes
  const { bajoPromedioCount, peligroCount, recursarCount } = calculateStatusCounters();

  return (
    <div className="flex">
      {/* Notificación */}
      {notification.show && (
        <div className="fixed top-4 right-4 bg-green-500 text-white px-4 py-2 rounded shadow-lg z-50 animate-fade-in-out">
          {notification.message}
        </div>
      )}

      {/* Status counters: Bajo promedio, Peligro, Recursar */}
      {Object.keys(filteredData).length > 0 && (
        <div className="fixed top-4 right-4 flex gap-3 z-40">
          {/* Bajo promedio */}
          {bajoPromedioCount > 0 && (
            <Link href="/riesgo" className="relative inline-flex items-center justify-center w-12 h-12 bg-blue-100 rounded-full shadow-sm" title="Bajo promedio">
              <MdTrendingDown className="text-blue-700" size={24} />
              <span className="absolute -top-1 -right-1 flex items-center justify-center w-6 h-6 bg-blue-500 text-white text-xs font-bold rounded-full">{bajoPromedioCount}</span>
            </Link>
          )}
          {/* Peligro de recursar */}
          {peligroCount > 0 && (
            <Link href="/riesgo" className="relative inline-flex items-center justify-center w-12 h-12 bg-yellow-100 rounded-full shadow-sm" title="Peligro de recursar">
              <MdWarningAmber className="text-yellow-700" size={24} />
              <span className="absolute -top-1 -right-1 flex items-center justify-center w-6 h-6 bg-yellow-500 text-white text-xs font-bold rounded-full">{peligroCount}</span>
            </Link>
          )}
          {/* Recursar */}
          {recursarCount >= 0 && (
            <Link href="/riesgo" className="relative inline-flex items-center justify-center w-12 h-12 bg-red-100 rounded-full shadow-sm" title="Recursar">
              <MdCancel className="text-red-400" size={24} />
              <span className="absolute -top-1 -right-1 flex items-center justify-center w-6 h-6 bg-red-600 text-white text-xs font-bold rounded-full">{recursarCount}</span>
            </Link>
          )}
        </div>
      )}

      {Object.keys(filteredData).length > 0 && (
        <>
          <Sidebar
            showColumnSelector={showColumnSelector}
            setShowColumnSelector={setShowColumnSelector}
            setShowColumnModal={setShowColumnModal}  
            downloadZip={downloadZip}
            onShowReportModal={() => setShowReportModal(true)}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            sortOrder={sortOrder}
            setSortOrder={setSortOrder}
            toggleSortDirection={() => setIsAscending(!isAscending)}
            isAscending={isAscending}
            columns={columns}
            visibleColumns={visibleColumns}
            toggleColumnVisibility={toggleColumnVisibility}
            onShowArchivedModal={() => setShowArchivedModal(true)}
            onShowScriptsModal={toggleShowScriptsModal}  
            setShowWhatsappInput={setShowWhatsappInput}
            showWhatsappInput={showWhatsappInput}
            whatsapp={whatsapp}
            setWhatsapp={setWhatsapp}
            clearAllData={handleClearAllData}
            handleFile1Change={handleFile1Change}
            handleFile2Change={handleFile2Change}
          />
        </>
      )}
      <ScriptsModal
        visible={showScriptsModal}
        onClose={closeScriptsModal}
        scripts={scripts}
        setScripts={setScripts}
      />
      <ReportModal
        visible={showReportModal}
        onClose={() => setShowReportModal(false)}
        students={filteredStudents}
        filteredData={filteredData}
        calculateSortingCriteria={calculateSortingCriteria}
        ponderationData={ponderationData}
      />
      <main className={`flex-1 p-8 pb-20 min-h-screen sm:p-20 transition-all duration-300 bg-gray-50 dark:bg-gray-800 ${showColumnSelector ? 'ml-64' : 'ml-16'}`}>
        <div className="flex flex-col gap-8 items-center sm:items-start w-full">
          <Image className="dark:invert" src="/image.png" alt="Next.js logo" width={540} height={114} priority />

          <h1 className="text-2xl font-bold dark:text-white">Cargar Archivos de Monitoreos</h1>

          {/* Cargar Archivos */}
          {showUploader && (
            <FileUploader
              onFile1Change={handleFile1Change}
              onFile2Change={handleFile2Change}
              onProcessFiles={handleProcessFilesWithHide}
            />
          )}

          <Loading isLoading={isLoading} />

          {/* Modal de selección de columnas */}
          <ColumnModal
            visible={showColumnModal}
            onClose={() => setShowColumnModal(false)}
            columns={columns}
            visibleColumns={visibleColumns}
            toggleColumnVisibility={toggleColumnVisibility}
          />

          {!showUploader && ( 
          <SortAndFilterControls
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            sortOrder={sortOrder}
            setSortOrder={setSortOrder}
            toggleSortDirection={toggleSortDirection}
            isAscending={isAscending}
            visibleCount={filteredStudents.length}
            uniqueTeachers={uniqueTeachers}
            uniqueGroups={uniqueGroups}
            selectedTeacher={selectedTeacher}
            setSelectedTeacher={setSelectedTeacher}
            selectedGroup={selectedGroup}
            setSelectedGroup={setSelectedGroup}
            uniqueSubjects={uniqueSubjects}
            selectedSubject={selectedSubject}
            setSelectedSubject={setSelectedSubject}
            uniqueTutors={uniqueTutors}
            selectedTutor={selectedTutor}
            setSelectedTutor={setSelectedTutor}
            uniqueScholarships={uniqueScholarships}
            selectedScholarship={selectedScholarship}
            setSelectedScholarship={setSelectedScholarship}
            uniqueTeams={uniqueTeams}
            selectedTeam={selectedTeam}
            setSelectedTeam={setSelectedTeam}
            selectedColor={selectedColor}
            setSelectedColor={setSelectedColor}
            uniqueSubjectCounts={uniqueSubjectCounts}
            selectedSubjectCount={selectedSubjectCount}
            setSelectedSubjectCount={setSelectedSubjectCount}
            uniqueSemesters={uniqueSemesters}
            selectedSemester={selectedSemester}
            setSelectedSemester={setSelectedSemester}
          />
          )}
          {/* Tarjetas de Estudiantes */}
          <StudentList students={filteredStudents} studentsData={filteredData} openModal={openModal} handleDeleteStudent={handleDeleteStudent} />

          {/* Sección de Archivados */}
          <ArchivedModal
            visible={showArchivedModal}
            onClose={() => setShowArchivedModal(false)}
            archivedStudents={archivedStudents}
            restoreStudent={restoreStudent}
            restoreAllStudents={restoreAllStudents}
          />

          {/* Modal de Detalles */}
          {selectedStudent && (
            <StudentModal
              student={selectedStudent}
              filteredData={filteredData}
              columns={columns}
              visibleColumns={visibleColumns}
              closeModal={closeModal}
              reorderColumns={reorderColumns}
              getFilledAColumns={getFilledAColumns}
              scripts={scripts}
              whatsapp={whatsapp}
              ponderationData={ponderationData}
              nomenclatureMap={nomenclatureMap}
              onNavigate={handleNavigateStudent}
              onArchive={handleArchiveFromModal}
            />
          )}
        </div>
      </main>
      </div>
  );
}