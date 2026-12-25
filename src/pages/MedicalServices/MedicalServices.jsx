import { useState, useEffect, useContext, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { db } from "../../firebase";
import { AuthContext } from "../../context/AuthContext";
import { createOrder } from "../../services/orderService";
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
} from "firebase/firestore";
import "./MedicalServices.css";

// 📱 WhatsApp pharmacy/business number
const WHATSAPP_NUMBER = "201104152249";

/**
 * Remove duplicate doctor documents by Firestore ID and normalized (name + specialty).
 */
function deduplicateDoctors(rawDocs) {
  const seenIds = new Set();
  const seenKeys = new Set();
  const unique = [];

  for (const item of rawDocs) {
    if (!item?.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);

    const normName = String(item.name || "").trim().toLowerCase();
    const normSpecialty = String(item.specialty || "").trim().toLowerCase();
    const identityKey = `${normName}::${normSpecialty}`;

    if (normName && seenKeys.has(identityKey)) continue;
    if (normName) seenKeys.add(identityKey);

    unique.push(item);
  }

  return unique;
}

export default function MedicalServices() {
  const { user, userData } = useContext(AuthContext);
  const [activeTab, setActiveTab] = useState("medicine"); // "medicine" | "doctors"
  const [doctors, setDoctors] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [doctorsError, setDoctorsError] = useState(null);
  const fetchRequestIdRef = useRef(0);
  const isMountedRef = useRef(true);

  /* ── Medicine Order State ── */
  const [medicineForm, setMedicineForm] = useState({
    fullName: "",
    phone: "",
    address: "",
  });

  /* ── Admin Doctor CRUD State ── */
  const [showDoctorModal, setShowDoctorModal] = useState(false);
  const [doctorModalMode, setDoctorModalMode] = useState("add"); // "add" | "edit"
  const [editingDoctorId, setEditingDoctorId] = useState(null);
  const [doctorForm, setDoctorForm] = useState({
    name: "",
    specialty: "",
    hours: "",
    image: "",
  });

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingDoctorId, setDeletingDoctorId] = useState(null);

  /* ── Load Doctors from Firestore ── */
  const fetchDoctors = useCallback(async () => {
    const requestId = ++fetchRequestIdRef.current;

    try {
      setLoadingDoctors(true);
      setDoctorsError(null);

      const snapshot = await getDocs(collection(db, "doctors"));
      if (!isMountedRef.current || requestId !== fetchRequestIdRef.current) {
        return;
      }

      const rawData = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setDoctors(deduplicateDoctors(rawData));
    } catch (error) {
      if (!isMountedRef.current || requestId !== fetchRequestIdRef.current) {
        return;
      }
      console.error("Error fetching doctors:", error);
      setDoctors([]);
      setDoctorsError("تعذر تحميل قائمة الأطباء حالياً. يرجى المحاولة مرة أخرى.");
      toast.error("حدث خطأ أثناء تحميل بيانات الأطباء");
    } finally {
      if (isMountedRef.current && requestId === fetchRequestIdRef.current) {
        setLoadingDoctors(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    fetchDoctors();

    return () => {
      isMountedRef.current = false;
    };
  }, [fetchDoctors]);

  /* ── Medicine Handlers ── */
  const handleMedicineChange = (e) => {
    setMedicineForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleMedicineSubmit = async (e) => {
    e.preventDefault();

    const { fullName, phone, address } = medicineForm;


    try {
      // 1. Save in Firestore orders collection exactly like a normal product order
      const items = [
        {
          id: "medicine_order_" + Date.now(),
          name: "💊 طلب دواء (ملاحظات وروشتة عبر واتساب)",
          qty: 1,
          price: 0,
          discount: 0,
          image: "/medical-card.png",
        }
      ];

      const orderId = await createOrder({
        userId: user.uid,
        customer: {
          firstName: fullName,
          lastName: "",
          email: user.email || "",
          phone: phone,
          address: address,
        },
        items,
        totalPrice: 0,
      });

      // 2. Format WhatsApp redirect message
      let message = `💊 *طلب دواء جديد* 📝\n`;
      message += `━━━━━━━━━━━━━━━\n`;
      message += `رقم الطلب: #${orderId.slice(0, 8).toUpperCase()}\n`;
      message += `👤 الاسم: ${fullName}\n`;
      message += `📞 الهاتف: ${phone}\n`;
      message += `📍 العنوان: ${address}\n`;
      message += `━━━━━━━━━━━━━━━\n`;
      message += `(سأقوم بإرسال تفاصيل طلب الدواء وصورة الروشتة في الرسالة التالية)`;

      const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
      window.open(waUrl, "_blank");
      toast.success("تم إرسال البيانات وحفظ الطلب بنجاح!");
      setMedicineForm({ fullName: "", phone: "", address: "" });
    } catch (err) {
      console.error(err);
      toast.error("حدث خطأ أثناء حفظ الطلب. يرجى المحاولة مرة أخرى.");
    }
  };

  /* ── Admin Doctor CRUD Handlers ── */
  const handleDoctorChange = (e) => {
    setDoctorForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const openAddDoctorModal = () => {
    setDoctorForm({ name: "", specialty: "", hours: "", image: "" });
    setDoctorModalMode("add");
    setShowDoctorModal(true);
  };

  const openEditDoctorModal = (doctor) => {
    setDoctorForm({
      name: doctor.name || "",
      specialty: doctor.specialty || "",
      hours: doctor.hours || "",
      image: doctor.image || "",
    });
    setEditingDoctorId(doctor.id);
    setDoctorModalMode("edit");
    setShowDoctorModal(true);
  };

  const handleDoctorSubmit = async (e) => {
    e.preventDefault();
    if (!doctorForm.name || !doctorForm.specialty) {
      toast.warning("يرجى ملء الحقول المطلوبة (الاسم والتخصص)");
      return;
    }

    const payload = {
      name: doctorForm.name,
      specialty: doctorForm.specialty,
      hours: doctorForm.hours || "غير محدد",
      image: doctorForm.image || "/doctors/dr-ahmed.png", // default fallback
    };

    try {
      if (doctorModalMode === "add") {
        await addDoc(collection(db, "doctors"), payload);
        toast.success("تمت إضافة الطبيب بنجاح");
      } else {
        await updateDoc(doc(db, "doctors", editingDoctorId), payload);
        toast.success("تم تحديث بيانات الطبيب بنجاح");
      }
      setShowDoctorModal(false);
      fetchDoctors();
    } catch (error) {
      console.error("Error saving doctor:", error);
      toast.error("حدث خطأ أثناء حفظ البيانات");
    }
  };

  const openDeleteDoctorModal = (id) => {
    setDeletingDoctorId(id);
    setShowDeleteModal(true);
  };

  const confirmDeleteDoctor = async () => {
    try {
      await deleteDoc(doc(db, "doctors", deletingDoctorId));
      toast.success("تم حذف الطبيب بنجاح");
      setShowDeleteModal(false);
      fetchDoctors();
    } catch (error) {
      console.error("Error deleting doctor:", error);
      toast.error("حدث خطأ أثناء حذف الطبيب");
    }
  };

  return (
    <div className="medical-services-container">
      {/* Page Header */}
      <div className="medical-header">
        <h1>الخدمات الطبية والرعاية الصحية</h1>
        <p>اطلب أدويتك الطبية أو احجز موعد كشف مباشر مع أفضل الأطباء المتخصصين</p>
        <Link to="/store" className="go-to-medical-btn">الذهاب إلى المتجر 🛒</Link>
      </div>

      {/* Tabs Switcher */}
      <div className="medical-tabs">
        <button
          className={`tab-btn ${activeTab === "medicine" ? "active" : ""}`}
          onClick={() => setActiveTab("medicine")}
        >
          💊 طلب الأدوية
        </button>
        <button
          className={`tab-btn ${activeTab === "doctors" ? "active" : ""}`}
          onClick={() => setActiveTab("doctors")}
        >
          🚀 لمعرفه مواعيد واماكن الدكاتره
        </button>

      </div>

      {/* 🟢 TAB CONTENT: SIMPLIFIED MEDICINE FORM */}
      {activeTab === "medicine" && (
        <div className="medicine-section">
          <div className="medical-card-form">
            <h2> لطلب علاج</h2>
            <p className="card-subtitle">سيتم تحويلك مباشرة للواتساب لإرسال تفاصيل الدواء أو صورة الروشتة</p>

            <form onSubmit={handleMedicineSubmit} className="medical-form">


              <div className="form-group">
                <label>رقم الهاتف للتواصل</label>
                <input
                  type="tel"
                  name="phone"
                  value={medicineForm.phone}
                  onChange={handleMedicineChange}
                />
              </div>


              <button type="submit" className="submit-btn primary-btn-green">
                إرسال عبر واتساب 💬
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 🔵 TAB CONTENT: DOCTOR APPOINTMENTS GRID */}
      {activeTab === "doctors" && (
        <div className="doctors-section">
          <div className="doctors-grid-title">
            <h2>الأطباء المتوفرون بالعيادات الخارجية</h2>
            <p>تعرّف على الأطباء المتاحين وتخصصاتهم ومواعيد العمل</p>
          </div>

          {loadingDoctors ? (
            <div style={{ textAlign: "center", padding: "40px", fontSize: "18px" }}>جاري تحميل الأطباء...</div>
          ) : doctorsError ? (
            <div style={{ textAlign: "center", padding: "40px 20px" }}>
              <p style={{ color: "#ef4444", fontSize: "16px", marginBottom: "14px" }}>{doctorsError}</p>
              <button
                type="button"
                className="submit-btn primary-btn-green"
                style={{ width: "auto", padding: "10px 24px" }}
                onClick={fetchDoctors}
              >
                إعادة المحاولة
              </button>
            </div>
          ) : (
            <>
              {doctors.length === 0 && (
                <div style={{ textAlign: "center", padding: "40px 20px", fontSize: "17px", color: "var(--sub)" }}>
                  لا يوجد أطباء متاحين حالياً.
                </div>
              )}
              {(doctors.length > 0 || userData?.role === "admin") && (
                <div className="products-grid">
                  {doctors.map((doctor) => (
                    <div className="card" key={doctor.id}>
                      {/* Doctor Photo */}
                      <div className="doctor-photo-wrap">
                        <img src={doctor.image} alt={doctor.name} className="doctor-img" />
                      </div>

                      <div className="card-body">
                        <span className="category-badge">{doctor.specialty}</span>
                        <h3 style={{ margin: "5px 0" }}>{doctor.name}</h3>

                        {/* Doctor Info Details */}
                        <div className="doctor-info-row">
                          <span className="info-icon">🕒</span>
                          <span className="info-text">{doctor.hours}</span>
                        </div>

                        {/* Admin Actions */}
                        {userData?.role === "admin" && (
                          <div className="admin-actions">
                            <button className="edit-btn" onClick={() => openEditDoctorModal(doctor)}>
                              ✏️ تعديل
                            </button>
                            <button className="delete-btn" onClick={() => openDeleteDoctorModal(doctor.id)}>
                              🗑️ حذف
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Admin Add Doctor Card */}
                  {userData?.role === "admin" && (
                    <div className="card add-card" onClick={openAddDoctorModal} style={{ cursor: "pointer" }}>
                      <div className="card-body add-card-body">
                        <span className="plus">+</span>
                        <h3>إضافة طبيب</h3>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 🛠️ ADMIN: ADD / EDIT DOCTOR MODAL */}
      {showDoctorModal && (
        <div className="modal-overlay">
          <div className="modal-box booking-modal-box">
            <h3>{doctorModalMode === "add" ? "➕ إضافة طبيب جديد" : "✏️ تعديل بيانات الطبيب"}</h3>

            <form onSubmit={handleDoctorSubmit} className="modal-booking-form">
              <div className="form-group align-right">
                <label>اسم الطبيب</label>
                <input
                  type="text"
                  name="name"
                  placeholder="الاسم بالكامل"
                  value={doctorForm.name}
                  onChange={handleDoctorChange}
                  required
                />
              </div>

              <div className="form-group align-right">
                <label>التخصص</label>
                <input
                  type="text"
                  name="specialty"
                  placeholder="مثال: أخصائي باطنة"
                  value={doctorForm.specialty}
                  onChange={handleDoctorChange}
                  required
                />
              </div>

              <div className="form-group align-right">
                <label>مواعيد العمل</label>
                <input
                  type="text"
                  name="hours"
                  placeholder="مثال: يومياً من 4 م إلى 9 م"
                  value={doctorForm.hours}
                  onChange={handleDoctorChange}
                />
              </div>

              <div className="form-group align-right">
                <label>رابط صورة الطبيب (اختياري)</label>
                <input
                  type="text"
                  name="image"
                  placeholder="رابط الصورة أو مسارها"
                  value={doctorForm.image}
                  onChange={handleDoctorChange}
                />
              </div>

              <div className="modal-actions" style={{ marginTop: "20px" }}>
                <button type="submit" className="yes-btn" style={{ background: "#8b5cf6" }}>
                  {doctorModalMode === "add" ? "إضافة الطبيب" : "حفظ التعديلات"}
                </button>
                <button type="button" className="no-btn" onClick={() => setShowDoctorModal(false)}>
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 🛠️ ADMIN: DELETE DOCTOR CONFIRMATION MODAL */}
      {showDeleteModal && (
        <div className="modal-overlay">
          <div className="modal-box">
            <h3>هل أنت متأكد من حذف هذا الطبيب نهائياً؟</h3>
            <p style={{ color: "var(--sub)", fontSize: "14px", margin: "10px 0 20px" }}>لا يمكن التراجع عن هذا الإجراء.</p>

            <div className="modal-actions">
              <button className="yes-btn" onClick={confirmDeleteDoctor}>
                نعم، احذف
              </button>
              <button className="no-btn" onClick={() => setShowDeleteModal(false)}>
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
