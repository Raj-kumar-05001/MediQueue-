import React from 'react';
import { useParams, Navigate, useLocation } from 'react-router-dom';

export default function BookAppointment() {
  const { doctorId } = useParams();
  const location = useLocation();

  if (doctorId) {
    return <Navigate to={`/doctors/${doctorId}`} state={location.state} replace />;
  }
  return <Navigate to="/doctors" replace />;
}
