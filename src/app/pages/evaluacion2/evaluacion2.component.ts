import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, FormArray } from '@angular/forms';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, of } from 'rxjs';
import { AuthService, UserData } from '../../services/auth.service';

interface Section {
  title: string;
  questions: string[];
}

@Component({
  selector: 'app-evaluacion2',
  templateUrl: './evaluacion2.component.html',
  styleUrls: ['./evaluacion2.component.css']
})
export class Evaluacion2Component implements OnInit {
  evaluacion2Form: FormGroup;
  mensajeError: string = '';
  mostrarMensaje: boolean = false;
  mensajeExito: string = '';
  mostrarMensajeExito: boolean = false;
  sections = [
    //SECCION 1: "Fundamentacion normativa correcta"
    {
      id: '1',
      title: 'Fundamentacion normativa correcta de la sentencia, analizaremos si el juez aplicó de manera adecuada las normas jurídicas y si esta aplicación representa la mejor argumentación posible conforme al derecho. *',
      questions: [
        'Parámetro 1: Selección de normas: ¿El juez utiliza disposiciones relevantes de la Constitución y de la ley específicamente?',
        'Parámetro 2: Interpretación de normas: ¿La interpretación del juez es coherente con el contenido de cada norma?',
        'Parámetro 3: Aplicación de las normas: ¿La aplicación de las normas a los hechos es lógica y directa?',
      ]
    },
    //SECCION 2: "Fundamentacion Factica"
    {
      id: '2',
      title: 'Fundamentación fáctica correcta de la sentencia, se revisa si el juez ha realizado una valoración adecuada y exhaustiva de las pruebas y si la fundamentación representa la mejor argumentación posible conforme a los hechos. *',
      questions: [
        'Parámetro 1: Selección y Presentación de las Pruebas: ¿El juez examina y selecciona las pruebas pertinentes para resolver el problema?',
        'Parámetro 2: Análisis y Valoración de las Pruebas: ¿El juez valora cada prueba en relación con su relevancia en el proceso?',
        'Parámetro 3: Conexión de los Hechos con la Decisión: ¿El juez vincula los hechos probados con la decisión final?'
      ]
    },
  ];
  isFormLocked: boolean = false;
  cargando: boolean = false; // Nueva propiedad para controlar el estado de carga
  numero_proceso: string = '';
  asunto: string = '';
  estudiante: string = '';
  docente: string = '';
  saved = false;
  docenteSaved = false;
  selectedButton: string | null = null;
  isDocente = false;
  archivoURL = "";
  alertModalVisible = false;
  alertModalMessage = '';
  confirmModalVisible = false;
  isConfirmModal = false;
  private _pendingGuardar: (() => void) | null = null;

  // Usamos UserData importado y añadimos currentUserData
  currentUser: Observable<UserData | null | undefined> = of(null);
  currentUserData: UserData | null = null;

  calificarState: { [key: string]: boolean } = {};
  calificaciones: { [key: string]: string } = {};
  buttonStates: { [key: string]: string } = {};
  docenteSelections: { [key: string]: boolean } = {};
  studentSelections: { [key: string]: boolean } = {};
  mostrarRetroalimentacion: { [key: string]: boolean } = {};
  private isSubmitting = false

  cdRef: any;
  constructor(
    private fb: FormBuilder,
    private firestore: AngularFirestore,
    private router: Router,
    private route: ActivatedRoute,
    private afAuth: AngularFireAuth,
    private changeDetectorRef: ChangeDetectorRef
  ) {
    this.evaluacion2Form = this.fb.group({
      numero_proceso: [''],
      saved: [false],
      docenteSaved: [false],
      sentenceSubject: this.fb.array([]),
      multicomponent: this.fb.group({ // Grupo anidado
        multiOption: [''] // Cambiado de FormArray a control simple
      }),
      other: this.fb.group({
        otherSubject: ['']
      }),
      sentenceSubject_calificacion: [''],
      sentenceSubject_retroalimentacion: [''],
      judgeAnalysis: [''],
      reasonsNormative: [''],
      reasonsNormative_calificacion: [''],
      reasonsNormative_retroalimentacion: [''],
      recursosHorizontales: [''],
      recursoHorizontalTipo: [''],
      recursoHorizontalOtro: [''],
      recursosVerticales: [''],
      recursoVerticalTipo: [''],
      recursoVerticalOtro: [''],
      discusion_calificacion: [''],
      discusion_retroalimentacion: [''],
    });
  }

  finalizarEvaluacion() {
    // Redirección simple si se decide no bloquear
    this.router.navigate(['/principal']);
  }

  guardarYFinalizar(event: Event) {
    event.preventDefault();

    const doGuardar = () => {
      this.submitForm(true, true);
      setTimeout(() => {
        if (!this.isDocente) {
          this.alertModalMessage = 'Se ha finalizado el proceso de análisis y evaluación de la motivación de la sentencia, la información quedará pendiente para que el docente realice la validación.';
          this.alertModalVisible = true;
        } else {
          this.mostrarMensajeExitoFuncion('Se ha guardado la sección');
          setTimeout(() => this.router.navigate(['/principal']), 2000);
        }
      }, 1500);
    };

    if (this.tieneCamposVacios() && !this.isDocente) {
      this.alertModalMessage = 'Tiene campos vacíos, complételos para avanzar.';
      this.isConfirmModal = false;
      this.confirmModalVisible = true;
      return;
    } else if (this.isDocente && this.tieneValidacionesPendientesDocente()) {
      this.alertModalMessage = 'Por favor, validar todas las preguntas antes de continuar.';
      this.isConfirmModal = false;
      this.confirmModalVisible = true;
      return;
    } else {
      doGuardar();
    }
  }

  /** Devuelve true si el docente tiene validaciones pendientes */
  tieneValidacionesPendientesDocente(): boolean {
    const data = this.evaluacion2Form.getRawValue();
    const sectionsToCheck = [
      'sentenceSubject_calificacion',
      'reasonsNormative_calificacion',
      'discusion_calificacion'
    ];
    let completados = 0;
    for (const campo of sectionsToCheck) {
      const val = data[campo];
      if (val === 'Correcto' || val === 'Validado' || val === 'Incorrecto' || val === 'No validado') {
        completados++;
      }
    }

    // Verificar también las calificaciones de las secciones dinámicas
    this.sections.forEach((_, index) => {
      const val = data[`section${index}_calificacion`];
      if (val === 'Correcto' || val === 'Validado' || val === 'Incorrecto' || val === 'No validado') {
        completados++;
      }
    });

    return completados < (sectionsToCheck.length + this.sections.length);
  }

  /** Devuelve true si alguno de los campos del estudiante está vacío */
  tieneCamposVacios(): boolean {
    const values = this.evaluacion2Form.getRawValue();

    // 1. Materia (sentenceSubject)
    if (!values.sentenceSubject) return true;
    if (values.sentenceSubject === 'Other' && (!values.other || !values.other.otherSubject)) return true;

    // 2. Secciones dinámicas (Likert)
    for (let sIndex = 0; sIndex < this.sections.length; sIndex++) {
      for (let qIndex = 0; qIndex < this.sections[sIndex].questions.length; qIndex++) {
        const val = values[`section${sIndex}_question${qIndex}`];
        if (val === null || val === undefined || val === '') return true;
      }
    }

    // 3. Fundamentación Normativa
    if (!values.judgeAnalysis) return true;
    if (!values.reasonsNormative) return true;

    // 4. Discusión (Recursos)
    if (!values.recursosHorizontales) return true;
    if (values.recursosHorizontales === 'si') {
      if (!values.recursoHorizontalTipo) return true;
      if (values.recursoHorizontalTipo === 'otro' && !values.recursoHorizontalOtro) return true;
    }

    if (!values.recursosVerticales) return true;
    if (values.recursosVerticales === 'si') {
      if (!values.recursoVerticalTipo) return true;
      if (values.recursoVerticalTipo === 'otro' && !values.recursoVerticalOtro) return true;
    }

    return false;
  }

  /** Verifica recursivamente si hay valores vacíos (Fallback para seguridad) */
  private hayVaciosEnValor(val: any, key: string): boolean {
    const ignorar = ['calificacion', 'retroalimentacion', 'saved', 'docenteSaved', 'timestamp', 'numero_proceso', 'valida', 'showCalificar'];
    if (ignorar.some(k => key.toLowerCase().includes(k))) return false;
    if (val === null || val === undefined || val === '') return true;
    if (typeof val === 'boolean') return false;
    if (Array.isArray(val)) return val.length === 0 || val.some((v: any) => this.hayVaciosEnValor(v, key));
    if (typeof val === 'object') return Object.entries(val).some(([k, v]) => this.hayVaciosEnValor(v, k));
    return false;
  }

  /** El usuario confirmó continuar con campos vacíos */
  onConfirmContinuar(): void {
    this.confirmModalVisible = false;
    if (this._pendingGuardar) {
      this._pendingGuardar();
      this._pendingGuardar = null;
    }
  }

  /** El usuario canceló, cerrar modal */
  onCancelConfirm(): void {
    this.confirmModalVisible = false;
    this._pendingGuardar = null;
  }

  /** Cierra el modal de alerta y navega a principal */
  onAlertModalClose(): void {
    this.alertModalVisible = false;
    this.router.navigate(['/principal']);
  }

  formatQuestion(question: string): string {
    return question.replace(/(Parámetro \d+:)/, '<strong>$1</strong>');
  }

  isMultiOption(value: string | null): boolean {
    return value === 'MultiComponent' ||
      value === 'MultiCivil' ||
      value === 'MultiPenal';
  }
  initForm() {
    const formGroup: { [key: string]: any } = {
      numero_proceso: [''],
      saved: [false],
      docenteSaved: [false],
      sentenceSubject: [''],
      other: this.fb.group({
        otherSubject: ['']
      }),
      judgeAnalysis: [''],
      reasonsNormative: [''],
      recursosHorizontales: [''],
      recursoHorizontalTipo: [''],
      recursoHorizontalOtro: [''],
      recursosVerticales: [''],
      recursoVerticalTipo: [''],
      recursoVerticalOtro: [''],
      discusion_calificacion: [''],
      discusion_retroalimentacion: [''],
      sentenceSubject_calificacion: [''],
      sentenceSubject_retroalimentacion: [''],
      reasonsNormative_calificacion: [''],
      reasonsNormative_retroalimentacion: [''],
    };

    this.sections.forEach((section, sIndex) => {
      section.questions.forEach((_, qIndex) => {
        formGroup[`section${sIndex}_question${qIndex}`] = [''];
      });
      formGroup[`section${sIndex}_calificacion`] = [''];
      formGroup[`section${sIndex}_retroalimentacion`] = [''];
    });

    this.evaluacion2Form = this.fb.group(formGroup);
  }

  ngOnInit() {
    this.initForm();
    this.route.queryParamMap.subscribe(params => {
      this.numero_proceso = params.get('numero_proceso') || '';
      this.asunto = params.get('asunto') || '';
      this.estudiante = params.get('estudiante') || '';
      this.docente = params.get('docente') || '';
      this.archivoURL = params.get('archivoURL') || '';
      this.evaluacion2Form.patchValue({
        numero_proceso: this.numero_proceso
      });
      this.loadEvaluacion2Data(this.numero_proceso);
      this.loadUserData();
      this.checkDocenteSaved();
      setTimeout(() => {
        // console.log('isDocente:', this.isDocente);
        // console.log('saved:', this.evaluacion2Form.get('saved')?.value);
        // console.log('buttonStates:', this.buttonStates);
        // console.log('Form value:', this.evaluacion2Form.value);
        this.checkLockStatus(); // Movemos esto aquí para asegurar que se verifique al cargar
      }, 1000);
    });
  }

  checkLockStatus() {
    this.firestore.collection('locks').doc(this.numero_proceso).valueChanges().subscribe((data: any) => {
      if (data && data.locked) {
        this.evaluacion2Form.disable();
        this.isFormLocked = true;
      } else {
        // Si no está bloqueado en la base, habilitamos el formulario
        if (this.isFormLocked) {
          this.evaluacion2Form.enable();
          this.isFormLocked = false;
        }
      }
    });
  }

  /**
   * Bloquea la sentencia permanentemente para finalizar el proceso de revisión.
   * - Actualiza el flag 'locked' en la colección 'locks'.
   * - Actualiza el flag 'isLocked' en la sentencia para reflejarlo en el listado.
   * - Deshabilita el formulario localmente.
   */
  bloquearSentencia() {
    if (!confirm('¿Está seguro de BLOQUEAR esta sentencia? Ya no se podrán hacer cambios y será redirigido al menú principal.')) return;

    this.cargando = true;
    this.firestore.collection('locks').doc(this.numero_proceso).set({ locked: true })
      .then(async () => {
        // Actualizar flag en sentencias para que se vea en el listado
        const sentenciaQuery = await this.firestore.collection('sentencias', ref => ref.where('numero_proceso', '==', this.numero_proceso)).get().toPromise();
        if (sentenciaQuery && !sentenciaQuery.empty) {
          await sentenciaQuery.docs[0].ref.update({ isLocked: true });
        }

        this.evaluacion2Form.disable();
        this.isFormLocked = true;
        this.cargando = false;
        this.mostrarMensajeExitoFuncion('Sentencia bloqueada correctamente. Redirigiendo...');

        // Redireccionar al principal después de bloquear
        setTimeout(() => {
          this.router.navigate(['/principal']);
        }, 2000);
      })
      .catch(error => {
        // console.error("Error locking form: ", error);
        this.cargando = false;
        this.mostrarMensajeError('Error al bloquear la sentencia');
      });
  }

  // NUEVA FUNCIÓN: Desbloquear Sentencia
  desbloquearSentencia() {
    if (!confirm('¿Desea DESBLOQUEAR la sentencia para editarla nuevamente?')) return;

    this.cargando = true;
    this.firestore.collection('locks').doc(this.numero_proceso).delete()
      .then(async () => {
        // Actualizar flag en sentencias
        const sentenciaQuery = await this.firestore.collection('sentencias', ref => ref.where('numero_proceso', '==', this.numero_proceso)).get().toPromise();
        if (sentenciaQuery && !sentenciaQuery.empty) {
          await sentenciaQuery.docs[0].ref.update({ isLocked: false });
        }

        this.evaluacion2Form.enable();
        this.isFormLocked = false;
        this.cargando = false;
        this.mostrarMensajeExitoFuncion('Sentencia desbloqueada. Puede editar ahora.');
      })
      .catch(error => {
        console.error("Error unlocking form: ", error);
        this.cargando = false;
        this.mostrarMensajeError('Error al desbloquear la sentencia');
      });
  }

  disableFormControls(formGroup: FormGroup | FormArray) {
    Object.keys(formGroup.controls).forEach(key => {
      const control = formGroup.get(key);
      if (control instanceof FormGroup || control instanceof FormArray) {
        this.disableFormControls(control);
      } else {
        control?.disable();
      }
    });
  }

  // LÓGICA USERDATA ACTUALIZADA
  loadUserData() {
    this.afAuth.user.subscribe(user => {
      if (user) {
        this.firestore.collection('users').doc(user.uid).valueChanges().subscribe((userData: any) => {
          // Guardamos el usuario centralizado
          this.currentUserData = userData as UserData;
          // Verificamos rol de docente o si es admin (para permisos)
          this.isDocente = userData && (userData.role === 'docente' || userData.isAdmin === true);
        });
      }
    });
  }

  /**
   * Guarda la evaluación de motivación correcta.
   * Si es docente, marca la revisión.
   */
  submitForm(redirecting: boolean = false, fromGuardarYContinuar: boolean = false) {
    // Quitar validaciones estrictas temporalmente
    // if (this.evaluacion2Form.valid) {
    this.isSubmitting = true;
    this.cargando = true;
    const analisisData = this.evaluacion2Form.value;

    if (!this.isDocente && fromGuardarYContinuar) {
      analisisData.saved = true;
    }

    if (this.isDocente && fromGuardarYContinuar) {
      analisisData.docenteSaved = true;
    }

    this.firestore.collection('evaluacion2').doc(this.numero_proceso).set(analisisData, { merge: true })
      .then(() => {
        if (this.isDocente && fromGuardarYContinuar) {
          this.docenteSaved = true;
        }
        this.cargando = false;
        if (!this.isDocente && fromGuardarYContinuar) {
          this.saved = true;
          this.evaluacion2Form.patchValue({ saved: true });
        }
        // console.log('Form submitted and saved:', analisisData);
        this.mostrarMensajeExitoFuncion('Se ha guardado la sección');
        // CAMBIO CLAVE: Solo recarga si NO vamos a redirigir
        if (!redirecting) {
          setTimeout(() => {
            this.isSubmitting = false;
            window.location.reload();
          }, 1000);
        } else {
          // Si estamos redirigiendo, no recargamos, solo quitamos el estado de submit
          this.isSubmitting = false;
        }
      })
      .catch(error => {
        // console.error("Error saving document: ", error);
        this.cargando = false;
      });
    // } else {
    //   this.isSubmitting = false;
    //   this.mostrarMensajeError('Por favor, llene todos los campos antes de guardar.');
    // }
  }

  mostrarMensajeError(mensaje: string) {
    this.mensajeError = mensaje;
    this.mostrarMensaje = true;
  }

  mostrarMensajeExitoFuncion(mensaje: string) {
    this.mensajeExito = mensaje;
    this.mostrarMensajeExito = true;
    this.cargando = false;
    setTimeout(() => {
      this.mostrarMensajeExito = false;
      this.mensajeExito = '';
    }, 3000);
  }

  loadCalificaciones(data: any) {
    this.buttonStates = {}; // Reinicia buttonStates
    this.updateButtonStates(data);
    this.changeDetectorRef.detectChanges(); // Forzar actualización de la vista
  }

  updateButtonStates(data: any) {
    Object.keys(data).forEach(key => {
      if (key.endsWith('_calificacion')) {
        this.buttonStates[key] = data[key];
      }
    });
  }

  loadEvaluacion2Data(numero_proceso: string) {
    this.firestore.collection('evaluacion2').doc(numero_proceso).get().subscribe(
      (doc) => {
        if (doc.exists) {
          const data = doc.data() as any;
          this.evaluacion2Form.patchValue(data);
          this.updateButtonStates(data);
        }
      },
      (error) => {
        // console.error("Error loading document: ", error);
      }
    );
  }

  updateFormArray(controlName: string, values: any[]) {
    const formArray = this.evaluacion2Form.get(controlName) as FormArray;
    formArray.clear();
    if (values && Array.isArray(values)) {
      values.forEach(value => {
        formArray.push(this.fb.control(value));
      });
    }
  }

  checkDocenteSaved() {
    this.firestore.collection('evaluacion2').doc(this.numero_proceso).valueChanges()
      .subscribe((data: any) => {
        if (data && data.saved) {
          this.docenteSaved = data.docenteSaved || false;
        }
      });
  }

  setFormArrayValues(controlName: string, values: any[]) {
    const formArray = this.evaluacion2Form.get(controlName) as FormArray;
    if (values) {
      values.forEach(value => {
        formArray.push(this.fb.control(value));
      });
    }
  }

  setSentenceSubject(subjects: string[]) {
    const sentenceSubject = this.evaluacion2Form.get('sentenceSubject') as FormArray;
    subjects.forEach(subject => {
      sentenceSubject.push(this.fb.control(subject));
    });
  }

  setMultiOption(options: string[]) {
    const multiOption = this.evaluacion2Form.get('multicomponent.multiOption') as FormArray;
    options.forEach(option => {
      multiOption.push(this.fb.control(option));
    });
  }

  toggleCalificar(section: string) {
    this.calificarState[section] = !this.calificarState[section];
  }

  toggleCalificar2(key: string) {
    this.calificarState[key] = !this.calificarState[key];
  }

  setCalificacion(controlName: string, value: string) {
    const mappedValue = value === 'Correcto' ? 'Validado' : (value === 'Incorrecto' ? 'No validado' : value);
    this.evaluacion2Form.get(controlName)?.setValue(mappedValue);
    this.buttonStates[controlName] = mappedValue;
    this.saveFormChanges();
    this.changeDetectorRef.detectChanges();
  }

  setCalificacion2(controlName: string, value: string) {
    const mappedValue = value === 'Correcto' ? 'Validado' : (value === 'Incorrecto' ? 'No validado' : value);
    this.evaluacion2Form.get(controlName)?.setValue(mappedValue);
    this.buttonStates[controlName] = mappedValue;
    this.saveFormChanges();
    this.changeDetectorRef.detectChanges();
  }

  isButtonSelected2(controlName: string, value: string): boolean {
    const currentVal = this.evaluacion2Form.get(controlName)?.value;
    if (value === 'Correcto') return currentVal === 'Validado' || currentVal === 'Correcto';
    if (value === 'Incorrecto') return currentVal === 'No validado' || currentVal === 'Incorrecto';
    return currentVal === value;
  }


  isButtonSelected(controlPath: string, calificacion: string): boolean {
    const currentVal = this.buttonStates[controlPath];
    if (calificacion === 'Correcto') return currentVal === 'Validado' || currentVal === 'Correcto';
    if (calificacion === 'Incorrecto') return currentVal === 'No validado' || currentVal === 'Incorrecto';
    return currentVal === calificacion;
  }

  getCalificacionValue(controlName: string): string {
    const value = this.evaluacion2Form.get(controlName)?.value;
    // Traduce 'No Calificado' a 'Pendiente de validar' solo para visualización
    if (!value || value === 'No Calificado' || value === 'No calificado') return 'Pendiente de validar';
    if (value === 'Correcto') return 'Validado';
    if (value === 'Incorrecto') return 'No validado';
    return value;
  }

  getRetroalimentacionValue(controlName: string): string {
    const value = this.evaluacion2Form.get(controlName)?.value;
    return value || 'Sin retroalimentación';
  }

  redirectToEvaluacion() {
    this.submitForm(true, false);
    setTimeout(() => {
      this.router.navigate(['/evaluacion'], {
        queryParams: {
          numero_proceso: this.numero_proceso,
          asunto: this.asunto,
          estudiante: this.estudiante,
          docente: this.docente,
          archivoURL: this.archivoURL
        }
      });
    }, 1500);
  }

  saveFormChanges() {
    const formData = this.evaluacion2Form.value;
    // Eliminado: formData.saved = true; para evitar activar el flag en guardados parciales
    this.firestore.collection('evaluacion2').doc(this.numero_proceso).update(formData)
      .then(() => {
        // No actualizamos saved localmente tampoco
      });
  }

  toggleRetroalimentacion(sectionId: string) {
    this.mostrarRetroalimentacion[sectionId] = !this.mostrarRetroalimentacion[sectionId];
  }
}
