from fastapi import APIRouter, Depends, HTTPException, Body
from sqlalchemy.orm import Session
from sqlalchemy import desc
from sqlalchemy.exc import OperationalError
from db.database import SessionLocal
from db.models import CheckIn, Prescription, Report
from typing import Dict, Any, List, Optional
import json 
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/appointments", tags=["appointments"])

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

@router.get("/get-patient-context")
def get_patient_context():
    """
    Get complete patient medical context for pre-loading into agent.
    Returns the full medical profile from medical_data.json.
    """
    try:
        from utils.medical_rag import get_appointment_relevant_info, get_complete_medical_profile
        
        # Get appointment-relevant information
        medical_context = get_appointment_relevant_info()
        
        return {
            "success": True,
            "context": medical_context,
            "message": "Patient medical context retrieved successfully"
        }
    
    except Exception as e:
        import traceback
        logger.error(f"Error getting patient context: {e}\n{traceback.format_exc()}")
        raise HTTPException(status_code=500, detail=f"Error retrieving patient context: {str(e)}")

@router.post("/get-medical-history")
def get_medical_history(
    query: Dict[str, Any] = Body(...),
    db: Session = Depends(get_db)
):
    """
    RAG tool: Get comprehensive medical history from medical_data.json and database.
    This is the primary tool for the appointment booking agent to understand patient's medical situation.
    """
    try:
        from utils.medical_rag import search_medical_data, get_appointment_relevant_info, get_complete_medical_profile
        
        search_query = query.get("query", "").lower().strip()
        
        # Use RAG to search medical_data.json
        if not search_query or search_query in ['all', 'everything', 'complete', 'full', 'summary', 'overview']:
            # Get complete profile for general queries
            if search_query in ['summary', 'overview']:
                medical_info = get_appointment_relevant_info()
            else:
                medical_info = get_complete_medical_profile()
        else:
            # Search based on specific query
            medical_info = search_medical_data(search_query)
        
        # Also get recent database entries for additional context
        checkins = db.query(CheckIn).order_by(desc(CheckIn.timestamp)).limit(5).all()
        prescriptions = db.query(Prescription).order_by(desc(Prescription.timestamp)).limit(5).all()
        reports = db.query(Report).order_by(desc(Report.timestamp)).limit(5).all()
        
        # Format database entries
        db_context = []
        
        if checkins:
            db_context.append("\n=== RECENT CHECK-INS FROM DATABASE ===")
            for c in checkins[:3]:
                summary_text = c.summary.get("summary", "") if isinstance(c.summary, dict) else (c.summary or "")
                db_context.append(f"- {c.timestamp.strftime('%Y-%m-%d') if c.timestamp else 'N/A'}: Mood: {c.mood or 'N/A'}, Symptoms: {c.symptoms if isinstance(c.symptoms, list) else 'N/A'}, Summary: {summary_text[:100]}")
        
        if prescriptions:
            db_context.append("\n=== RECENT PRESCRIPTIONS ===")
            for p in prescriptions[:3]:
                db_context.append(f"- {p.prescription_date or 'N/A'}: {p.doctor_name or 'Dr. Unknown'} - Diagnosis: {p.diagnosis or 'N/A'}, Medicines: {len(p.medicines) if isinstance(p.medicines, list) else 0} medications")
        
        if reports:
            db_context.append("\n=== RECENT LAB REPORTS ===")
            for r in reports[:3]:
                db_context.append(f"- {r.report_date or 'N/A'}: Risk: {r.overall_risk or 'N/A'}, Severity: {r.severity or 'N/A'}, Findings: {len(r.key_findings) if isinstance(r.key_findings, list) else 0} key findings")
        
        # Combine RAG results with database context
        combined_response = medical_info
        if db_context:
            combined_response += "\n\n" + "\n".join(db_context)
        
        return {
            "success": True,
            "data": combined_response,
            "summary": "Medical history retrieved from patient medical profile and recent database entries."
        }
    
    except Exception as e:
        import traceback
        logger.error(f"Error in get_medical_history: {e}\n{traceback.format_exc()}")
        raise HTTPException(status_code=500, detail=f"Error fetching medical history: {str(e)}")


@router.post("/send-email")
def send_email(email_data: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    """
    Send email via Gmail API with the latest overall medical report PDF attached.
    Additional attachments are strictly restricted to backend/uploads/overall_reports/.
    """
    import os
    import pathlib

    try:
        from utils.gmail_integration import send_email as send_gmail
        from db.models import OverallReport

        to = (email_data.get("to") or os.getenv("GOOGLE_RECEIVER_EMAIL", "")).strip()
        if not to:
            raise HTTPException(
                status_code=400,
                detail="Recipient email address ('to') is required (or set GOOGLE_RECEIVER_EMAIL in .env).",
            )

        subject = email_data.get("subject", "DailyCare Medical Report")
        body = email_data.get("body", "")

        backend_dir = pathlib.Path(__file__).parent.parent.resolve()
        allowed_dir = (backend_dir / "uploads" / "overall_reports").resolve()

        def _is_safe_report_path(candidate: str) -> Optional[str]:
            if not candidate:
                return None
            try:
                resolved = pathlib.Path(candidate).resolve()
                resolved.relative_to(allowed_dir)
                if resolved.is_file():
                    return str(resolved)
            except (ValueError, OSError):
                return None
            return None

        # Fetch the latest overall report from the database
        try:
            latest_report = (
                db.query(OverallReport)
                .order_by(desc(OverallReport.timestamp))
                .first()
            )
        except OperationalError as exc:
            logger.exception("Could not retrieve the latest medical report")
            raise HTTPException(
                status_code=503,
                detail="Report database unavailable. No email was sent. Please retry later.",
            ) from exc

        attachment_paths: List[str] = []
        if latest_report and latest_report.pdf_file_path:
            safe_latest = _is_safe_report_path(latest_report.pdf_file_path)
            if not safe_latest:
                # Try resolving relative to backend_dir
                safe_latest = _is_safe_report_path(str(backend_dir / latest_report.pdf_file_path))
            if safe_latest:
                attachment_paths.append(safe_latest)
                logger.info(f"Including latest medical report PDF: {safe_latest}")
            else:
                logger.warning(f"Latest report PDF not found or disallowed: {latest_report.pdf_file_path}")

        # Only allow optional additional attachments inside uploads/overall_reports/
        for att in email_data.get("attachments") or []:
            safe_att = _is_safe_report_path(att) or _is_safe_report_path(str(backend_dir / att))
            if safe_att and safe_att not in attachment_paths:
                attachment_paths.append(safe_att)
            elif att:
                logger.warning(f"Ignoring disallowed attachment path: {att}")

        result = send_gmail(
            to=to,
            subject=subject,
            body=body,
            attachment_paths=attachment_paths if attachment_paths else None,
        )

        if result.get("success"):
            return {
                **result,
                "attachments_sent": [os.path.basename(path) for path in attachment_paths],
            }
        raise HTTPException(status_code=500, detail=result.get("error", "Failed to send email"))

    except HTTPException:
        raise
    except ImportError:
        return {
            "success": False,
            "error": "Gmail API not configured. Please set up Google OAuth2 credentials.",
            "to": email_data.get("to", ""),
            "subject": email_data.get("subject", ""),
        }
    except Exception as e:
        import traceback
        logger.error(f"Error sending email: {e}\n{traceback.format_exc()}")
        raise HTTPException(status_code=500, detail=f"Error sending email: {str(e)}")


@router.post("/create-calendar-event")
def create_calendar_event(event_data: Dict[str, Any] = Body(...)):
    """
    Create calendar event via Google Calendar API (returns 501 if integration module is absent).
    """
    import os

    title = event_data.get("title", "")
    description = event_data.get("description", "")
    start_time = event_data.get("start_time", "")
    end_time = event_data.get("end_time", "")
    location = event_data.get("location", "")
    default_receiver = os.getenv("GOOGLE_RECEIVER_EMAIL", "").strip()
    attendees = event_data.get("attendees") or ([default_receiver] if default_receiver else [])

    try:
        from utils.calendar_integration import create_calendar_event as create_event

        result = create_event(
            title=title,
            description=description,
            start_time=start_time,
            end_time=end_time,
            location=location,
            attendees=attendees if attendees else None,
        )

        if result.get("success"):
            return result
        raise HTTPException(status_code=500, detail=result.get("error", "Failed to create calendar event"))

    except HTTPException:
        raise
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="Google Calendar integration is not implemented yet (missing backend/utils/calendar_integration.py).",
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error creating calendar event: {str(e)}")
