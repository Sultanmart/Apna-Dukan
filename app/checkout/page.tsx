"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string; name: string; category: string; price: string | number;
  mrp: string | number; image: string; stock: string | number; active: string | boolean;
};

type CartItem = {
  product_id: string; name: string; image?: string; price: number;
  mrp: number; quantity: number; subtotal: number;
};

const UPI_ID = "9559868648@ptaxis";
const WHATSAPP_NUMBER = "919559868648";
const STORE_NAME = "Apna Dukan";

export default function CheckoutPage() {
  const [user, setUser] = useState<any>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"UPI" | "COD">("UPI");
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [savedOrder, setSavedOrder] = useState<any>(null);

  useEffect(() => {
    async function initialize() {
      try {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError || !authData.user) {
          window.location.href = "/login";
          return;
        }
        setUser(authData.user);
        const metadata = authData.user.user_metadata || {};
        setName(metadata.full_name || metadata.name || "");
